// TAMBOUR · PontMini — émetteur du timecode par MIDI réseau (iOS 9).
// Même flux que interface/ui-dj-midi.js de TAMBOUR : canal 15, CC 20–29, 10 messages par trame (≈ 100 Hz).
//   état : bit0 = actif, bits 1–2 = q (0 none, 1 mono, 2 stéréo), bits 3–6 = époque (4 bits)
//   vitesse 14 bits ; position 28 bits (1/8192 s, +16384 s) ; horodatage 21 bits (1/4096 s, bouclé sur 512 s)
// La session MIDI réseau est ouverte et découvre les autres sessions « _apple-midi._udp » (TAMBOUR sur l'autre appareil) :
// une connexion RTP-MIDI est créée vers chacune. C'est ce que fait déjà le bouton CONNECTER de TAMBOUR.
// Licence : GPL-3.0 (voir CREDITS.md).
import Foundation
import CoreMIDI
import Darwin

final class MidiTcSender: NSObject, NetServiceBrowserDelegate, NetServiceDelegate {
    private var client = MIDIClientRef()
    private let session = MIDINetworkSession.default()
    private let nomReseau = "TAMBOUR Pont Mini"
    private var browser: NetServiceBrowser?
    private var services: [NetService] = []
    private var vus = Set<String>()
    private var ticksBase = 0
    private var dernierEpoch = -1
    private var tb = mach_timebase_info_data_t()
    private(set) var sessionsVues = 0

    override init() {
        super.init()
        mach_timebase_info(&tb)
        let st = MIDIClientCreate("TAMBOUR Pont Mini" as CFString, nil, nil, &client)
        if st != noErr { return }
        session.isEnabled = true
        session.connectionPolicy = .anyone
        session.networkName = nomReseau
        let b = NetServiceBrowser()
        b.delegate = self
        b.searchForServices(ofType: "_apple-midi._udp.", inDomain: "local.")
        browser = b
    }

    deinit {
        browser?.stop()
        if client != 0 { MIDIClientDispose(client) }
    }

    var resume: String {
        return "SESSIONS VUES " + String(sessionsVues) + " · CONNEXIONS " + String(session.connections().count)
    }

    // MARK: découverte des sessions MIDI réseau (RTP-MIDI / Bonjour)
    func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        if service.name == nomReseau { return }
        if vus.contains(service.name) { return }
        vus.insert(service.name)
        services.append(service)
        sessionsVues = vus.count
        service.delegate = self
        service.resolve(withTimeout: 3)
    }

    func netServiceDidResolveAddress(_ sender: NetService) {
        guard sender.port > 0 else { return }
        // déjà relié (même nom, même port) : ne pas empiler les connexions
        for c in session.connections() where c.host.name == sender.name && c.host.port == sender.port { return }
        let hote = MIDINetworkHost(name: sender.name, netService: sender)
        _ = session.addConnection(MIDINetworkConnection(host: hote))
    }

    func netService(_ sender: NetService, didNotResolve errorDict: [String : NSNumber]) { /* réessayé au prochain passage */ }

    func netServiceBrowser(_ browser: NetServiceBrowser, didRemove service: NetService, moreComing: Bool) {
        services.removeAll { $0 === service }
        vus.remove(service.name)
        sessionsVues = vus.count
    }

    // MARK: encodage / envoi
    private func maintenantTicks() -> Int {
        let ns = Double(mach_absolute_time()) * Double(tb.numer) / Double(tb.denom)
        return Int(ns / 1_000_000_000.0 * 4096.0)
    }

    // Appelée depuis le bloc de tap audio (thread temps réel) : pas de verrou, une seule allocation (le tableau).
    func envoyer(_ d: TimecodeDecoder) {
        if d.epoch != dernierEpoch { dernierEpoch = d.epoch; ticksBase = maintenantTicks() }
        let tt = (maintenantTicks() - ticksBase) & 0x1FFFFF
        let pn = max(0, min(268435455, Int(((d.position + 16384.0) * 8192.0).rounded())))
        let vv = max(-4.0, min(4.0, d.v))
        let vn = max(0, min(16383, Int(((vv + 4.0) / 8.0 * 16383.0).rounded())))
        let q = max(0, min(2, d.q))
        let etat = 1 | (q << 1) | ((d.epoch & 15) << 3)

        var octets = [UInt8](repeating: 0, count: 30)
        var k = 0
        func ajoute(_ cc: UInt8, _ valeur: Int) {
            octets[k] = 0xBE          // 0xB0 | canal 15 (0-based 14)
            octets[k + 1] = cc
            octets[k + 2] = UInt8(valeur & 127)
            k += 3
        }
        ajoute(20, etat)
        ajoute(21, (vn >> 7) & 127); ajoute(22, vn & 127)
        ajoute(23, pn & 127); ajoute(24, (pn >> 7) & 127); ajoute(25, (pn >> 14) & 127); ajoute(26, (pn >> 21) & 127)
        ajoute(27, tt & 127); ajoute(28, (tt >> 7) & 127); ajoute(29, (tt >> 14) & 127)

        var liste = MIDIPacketList()
        let premier = MIDIPacketListInit(&liste)
        let ajouté = octets.withUnsafeBufferPointer { (tampon: UnsafeBufferPointer<UInt8>) -> Bool in
            guard let base = tampon.baseAddress else { return false }
            return MIDIPacketListAdd(&liste, 1024, premier, 0, 30, base) != nil
        }
        if !ajouté { return }
        let destination = session.destinationEndpoint
        if destination != 0 { MIDISend(client, destination, &liste) }
    }
}

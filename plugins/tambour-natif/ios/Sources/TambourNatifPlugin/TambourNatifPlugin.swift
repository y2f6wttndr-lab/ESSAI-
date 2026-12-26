// TAMBOUR — module natif pour iPad (Capacitor 8).
//  • Ableton Link (LinkKit) : tempo, temps et phase, lecture / arrêt partagés entre les iPad du même Wi-Fi.
//    La page lit l'état (linkState) une trentaine de fois par seconde et cale le séquenceur dessus (www/interface/ui-link.js).
//  • MIDI réseau : la session CoreMIDI « réseau » est ouverte au démarrage ; elle apparaît comme un appareil MIDI ordinaire
//    (rôle TÉLÉCOMMANDE, table TAMBOUR RÉSEAU sur le canal 16).
//  • Manettes (GameController) : essai de ce qu'iOS voit des manettes (Joy-Con…), état lu par la page à intervalles réguliers
//    (RÉGLAGES › ESSAI MANETTES, www/interface/ui-manettes.js). Diagnostic : rien n'est affecté.
// Licence : GPL-3.0. LinkKit : licence d'Ableton (à vérifier avant toute diffusion de l'app).
import Foundation
import UIKit
import CoreMIDI
import AVFoundation
import AudioToolbox
import AVKit
import Capacitor
import GameController
import LinkKit
import MixfaderPont
import TBNoyauAtomique

@objc(TambourNatifPlugin)
public class TambourNatifPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TambourNatifPlugin"
    public let jsName = "TambourNatif"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "linkEnable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linkState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linkSetTempo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linkSetPlaying", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linkSetEnabled", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "linkSetStartStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "midiNetwork", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "midiNetworkList", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "midiNetworkConnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "midiNetworkDisconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "audioRoute", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tcStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tcStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tcSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tcBuffer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "usbState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "choisirEntree", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "permissionMicro", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "demanderPermissionMicro", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "djSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "sessionPlayback", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "devInfo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "audioBuffer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mixfaderStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "mixfaderStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manettes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manettesEtat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manettesArreter", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "entreeExterne", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "entreeChoisie", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "entreeEtat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "micStart", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "micStop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ttsVoix", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ttsRendre", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "veille", returnType: CAPPluginReturnPromise)
    ]

    private var link: ABLLinkRef?
    private var quantum: Double = 4
    private var routePending = false
    // iOS a refusé « haut-parleur + entrée platine » (il a pris le micro) : la sortie reste sur la platine, jusqu'au prochain branchement
    private var spkFail = false
    // [VINYLE · SORTIE IPAD] essai de sortie hors périphérique USB (setPreferredOutput n'existe pas sur AVAudioSession) :
    // on teste overrideOutputAudioPort(.speaker), puis on VÉRIFIE la route (entrée USB conservée + sortie non USB).
    private var sortieIpadEssai = false
    private var sortieIpadForcee = false
    private var sortieIpadRefusee = false
    // [VINYLE] lecture native du timecode
    private var tcEngine: AVAudioEngine?
    private var tcTimer: DispatchSourceTimer?
    // [DVS · ENTRÉE USB] veille de route : même sans notification, l'entrée USB est réaffirmée tant que le timecode sert.
    private var tcUsbTimer: DispatchSourceTimer?
    private var mfx: TBMixfader?
    private var tcWanted = false
    // [DVS · ENTRÉE USB] tcOpen conduit lui-même la bascule vers l'USB (setPreferredInput, attentes, seconde tentative).
    // Tant que ce drapeau est levé, AUCUNE réaffirmation de route ne doit toucher preferredInput : remettre nil puis
    // USB toutes les 250 ms annulait la bascule qu'iOS était justement en train de faire (l'entrée restait le micro).
    private var tcEntreeEnCours = false
    // [DVS · ENTRÉE USB] après démarrage : date du dernier « relâcher puis redemander l'USB » tenté par la veille.
    private var tcDernierForcage = Date.distantPast
    // [DVS · ENTRÉE USB] après démarrage : instant où la route réelle a quitté l'USB (nil = elle est sur USB).
    private var tcEntreePerdueDepuis: Date?
    // [DVS · SORTIE IPAD] true : l’iPad a refusé « entrée USB + haut-parleur » (defaultToSpeaker) et on est repassé
    // sans cette option — l’entrée USB marche alors, la sortie suit le périphérique USB (SORTIE SUR LA PLATINE).
    private var dvsSansHautParleur = false
    // [DVS · MICRO] réponse en attente de la demande d’autorisation microphone (demanderPermissionMicro / tcOpen).
    private var permissionMicroReponse: Bool?
    // [DVS · iPADOS 26] sélecteur d'entrée système (AVInputPickerInteraction) gardé le temps qu'il est affiché.
    private var selecteurEntree: AnyObject?
    private var micExterne = false   // [FREDONNE] prise au micro externe en cours : l'entrée reste sur l'appareil externe
    // [FREDONNE] verrou d'entrée : le port choisi par la page (nom iOS), réaffirmé tant que la prise dure.
    // iOS remet preferredInput à zéro à chaque changement de catégorie / de route, et WebKit (getUserMedia) peut
    // remettre le micro interne : sans ce verrou, le dongle Lightning/Bluetooth ne tient pas.
    private var micActif = false
    private var micNom: String?
    private var micType: String?
    private var micTimer: DispatchSourceTimer?
    // [BLUETOOTH] nombre de passages du minuteur depuis l'armement : WebKit peut reposer sa propre catégorie
    // juste après nous, on réaffirme donc la nôtre (avec A2DP + HFP) pendant les premiers passages.
    private var micVerifs = 0
    // [FREDONNE] repli : l'entrée choisie a disparu (lavalier débranché) → on enregistre avec le micro de l'iPad.
    // « fige » : pendant une prise, on ne change plus d'entrée tout seul (un dongle rebranché attend la prise suivante).
    private var micRepli = false
    private var micFige = false
    // [FREDONNE] enregistrement natif de la prise : WebKit ignore le dongle Lightning/Bluetooth (bug 211192),
    // AVAudioRecorder enregistre le port verrouillé ; la page décode le WAV et l'analyse comme avant.
    private var enregistreur: AVAudioRecorder?
    private var enregistreurFichier: URL?
    private var enregistreurNiveau: DispatchSourceTimer?
    // [FREDONNE · COURBE] position de lecture du PCM déjà envoyé à la page pendant la prise native
    private var pcmDebut = -1
    private var pcmLu = 0
    private var tcLastStart = Date.distantPast
    private var wantedBuffer: Double = 0   // [TAMPON] secondes, demandé par la page (RÉGLAGES › AUDIO › LATENCE) ; 0 = laisser iOS
    // [DVS · TAMPON] tampon du moteur vinyle : choix 5 / 10 / 20 ms, 10 ms par défaut, respecté AUSSI pendant le vinyle
    // (avant, tcOpen() forçait 5 ms pour toute la session et applyBuffer() ignorait le réglage tant que tcEngine existait).
    private var dvsBuffer: Double = 0.010
    // [DVS · MINUTERIE] file dédiée .userInteractive : la minuterie du timecode ne dépend plus de la file principale
    // (occupée par l'interface). Seul le notifyListeners final repasse par la file principale (Capacitor).
    private let tcQueue = DispatchQueue(label: "tambour.vinyle.timecode", qos: .userInteractive)
    private let tcDec = TCDecoder()
    // [MANETTES] essai : manettes dont nous avons allumé les capteurs de mouvement (éteints à l'arrêt)
    private var manCapteurs = Set<ObjectIdentifier>()
    // [TTS] voix naturelles du système (AVSpeechSynthesizer) rendues en PCM pour être figées dans un pad
    private let ttsSynth = AVSpeechSynthesizer()
    private var ttsEnCours = false

    override public func load() {
        // MIDI réseau ouvert d'office : les autres iPad (et les Mac) peuvent s'y connecter
        let s = MIDINetworkSession.default()
        s.isEnabled = true
        s.connectionPolicy = .anyone
        // [MODULE DJ] la session iOS n'est plus touchée au lancement : la page appelle djSession() seulement si le module DJ est allumé
        NotificationCenter.default.addObserver(self, selector: #selector(audioRouteChanged(_:)), name: AVAudioSession.routeChangeNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(tcConfigChanged(_:)), name: .AVAudioEngineConfigurationChange, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(audioInterrupted(_:)), name: AVAudioSession.interruptionNotification, object: nil)
        // [PAD K16-N3 NATIF] le pad remappé en touches clavier (F13–F24, Insert, Home, PageUp, Delete) est lu ici :
        // WKWebView ne transmet pas toujours les keydown d'un clavier externe (WebKit 149054). GCKeyboard les donne.
        NotificationCenter.default.addObserver(self, selector: #selector(clavierChange(_:)), name: .GCKeyboardDidConnect, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(clavierChange(_:)), name: .GCKeyboardDidDisconnect, object: nil)
        configurerClavier()
    }

    @objc private func clavierChange(_ n: Notification) {
        DispatchQueue.main.async { self.configurerClavier() }
    }

    private func configurerClavier() {
        guard let input = GCKeyboard.coalesced?.keyboardInput else { return }
        input.keyChangedHandler = { [weak self] _, _, keyCode, pressed in
            DispatchQueue.main.async {
                self?.notifyListeners("clavierNatif", data: ["code": keyCode.rawValue, "pressed": pressed])
            }
        }
    }

    // ============ [TTS] voix naturelles de l'iPad : liste + rendu PCM pour les pads ============
    @objc func ttsVoix(_ call: CAPPluginCall) {
        let pref = ["fr", "en", "es", "ja"]
        let L = AVSpeechSynthesisVoice.speechVoices().filter { v in pref.contains { v.language.lowercased().hasPrefix($0) } }
        var out: [[String: Any]] = []
        for v in L {
            out.append(["id": v.identifier, "nom": v.name, "langue": v.language, "genre": v.gender.rawValue, "qualite": v.quality.rawValue])
        }
        call.resolve(["voix": out])
    }

    @objc func ttsRendre(_ call: CAPPluginCall) {
        let texte = (call.getString("texte") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !texte.isEmpty else { call.reject("TEXTE VIDE"); return }
        DispatchQueue.main.async {
            if self.ttsEnCours { call.reject("RENDU NATUREL EN COURS"); return }
            self.ttsEnCours = true
            let u = AVSpeechUtterance(string: String(texte.prefix(200)))
            if let lg = call.getString("langue"), !lg.isEmpty, let v = AVSpeechSynthesisVoice(language: lg) { u.voice = v }
            if let nom = call.getString("voix"), !nom.isEmpty,
               let v = AVSpeechSynthesisVoice.speechVoices().first(where: { $0.name.caseInsensitiveCompare(nom) == .orderedSame }) { u.voice = v }
            let debit = call.getDouble("debit") ?? 0.5
            u.rate = Float(max(0.1, min(0.9, debit)))
            var samples: [Float] = []
            var sr: Double = 22050
            var fini = false
            self.ttsSynth.write(u) { buffer in
                guard let pcm = buffer as? AVAudioPCMBuffer else { return }
                if pcm.frameLength == 0 {
                    if fini { return }
                    fini = true
                    let data = samples.withUnsafeBufferPointer { Data(buffer: $0) }
                    let nom = u.voice?.name ?? "NATURELLE"
                    let langue = u.voice?.language ?? ""
                    DispatchQueue.main.async {
                        self.ttsEnCours = false
                        call.resolve(["data": data.base64EncodedString(), "sr": sr, "voix": nom, "langue": langue])
                    }
                    return
                }
                sr = pcm.format.sampleRate
                let n = Int(pcm.frameLength)
                if let ch = pcm.floatChannelData {
                    samples.append(contentsOf: UnsafeBufferPointer(start: ch[0], count: n))
                } else if let ci = pcm.int16ChannelData {
                    let p = ci[0]
                    for k in 0..<n { samples.append(Float(p[k]) / 32768.0) }
                } else if let ci = pcm.int32ChannelData {
                    let p = ci[0]
                    for k in 0..<n { samples.append(Float(p[k]) / 2147483648.0) }
                }
            }
        }
    }

    // ============ [TAMPON] taille du tampon de sortie ============
    // Le moteur web d'iOS 15 demande 128 échantillons (2,9 ms) quoi que dise la page : trop court pour un vieil iPad, le son
    // décroche des dizaines de fois par seconde (on l'entend comme de la saturation). On redemande le tampon voulu, et on le
    // redemande après chaque reprise (interruption, changement de sortie, fin du vinyle), car WebKit remet le sien en repartant.
    // [PLANTAGE] On ne désactive JAMAIS la session pour imposer cette préférence : WebKit possède l'unité d'E/S tant que le
    // contexte Web Audio tourne (voir applyBuffer).
    @objc func audioBuffer(_ call: CAPPluginCall) {
        let ms = call.getDouble("ms") ?? 0
        let force = call.getBool("force") ?? false
        DispatchQueue.main.async {
            self.wantedBuffer = max(0, min(0.1, ms / 1000))
            self.applyBuffer(force: force)
            DispatchQueue.main.asyncAfter(deadline: .now() + (force ? 0.8 : 0.4)) {
                let av = AVAudioSession.sharedInstance()
                // [LATENCE] Safari n'expose ctx.outputLatency qu'à partir d'iOS 18.4 : la page utilise cette
                // estimation native quand il manque. La route permet aussi d'avertir en Bluetooth, où l'écart
                // entre la valeur annoncée par iOS et le retard réel des AirPods reste important.
                // [DVS · TAMPON] on journalise la valeur RÉELLEMENT accordée (ioBufferDuration) et la fréquence, pas seulement la demande.
                self.journaliserTampon(self.tcEngine != nil ? "vinyle" : "sortie")
                call.resolve([
                    "tamponMs": av.ioBufferDuration * 1000,
                    "frequence": av.sampleRate,
                    "demandeMs": self.wantedBuffer * 1000,
                    "dvsMs": self.dvsBuffer * 1000,
                    "vinyle": self.tcEngine != nil,
                    "latenceSortieMs": av.outputLatency * 1000,
                    "bluetooth": self.sortieBluetooth(av)
                ])
            }
        }
    }

    // [DVS · TAMPON] choix 5 / 10 / 20 ms (défaut 10 ms) : le tampon du moteur vinyle est réglable et respecté pendant le vinyle.
    @objc func tcBuffer(_ call: CAPPluginCall) {
        let ms = call.getDouble("ms") ?? 10
        DispatchQueue.main.async {
            self.dvsBuffer = max(0.005, min(0.020, ms / 1000))
            self.applyBuffer()
            self.journaliserTampon("vinyle")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                let av = AVAudioSession.sharedInstance()
                self.journaliserTampon("vinyle")
                call.resolve([
                    "demandeMs": self.dvsBuffer * 1000,
                    "tamponMs": av.ioBufferDuration * 1000,
                    "frequence": av.sampleRate,
                    "vinyle": self.tcEngine != nil
                ])
            }
        }
    }

    // [DVS · TAMPON] journal : demande et valeur réellement accordée par iOS (ioBufferDuration), avec la fréquence d'échantillonnage.
    private func journaliserTampon(_ quoi: String) {
        let av = AVAudioSession.sharedInstance()
        let demande = (tcEngine != nil ? dvsBuffer : wantedBuffer) * 1000
        NSLog("[TAMBOUR] tampon %@ : demandé %.1f ms · obtenu %.2f ms (ioBufferDuration) · %.0f Hz", quoi, demande, av.ioBufferDuration * 1000, av.sampleRate)
    }

    private func sortieBluetooth(_ av: AVAudioSession) -> Bool {
        av.currentRoute.outputs.contains { o in
            o.portType == .bluetoothA2DP || o.portType == .bluetoothLE || o.portType == .bluetoothHFP
        }
    }

    // Demande la préférence de tampon à iOS, sans jamais désactiver la session audio.
    // [PLANTAGE · WKWebView] WebKit possède la session et son unité d'E/S pendant que le contexte Web Audio tourne.
    // Un setActive(false) depuis le module natif coupe cette unité sous ses pieds : WebKit peut alors lever une assertion
    // (RBSServiceErrorDomain Code=1), perdre le son ou faire fermer l'app, surtout après un passage en arrière-plan.
    // On se contente donc de setPreferredIOBufferDuration (meilleur effort). « force » réapplique la préférence même si la
    // valeur courante est déjà dans la tolérance, mais ne touche jamais à l'état actif de la session. La valeur rendue à la
    // page reste la valeur RÉELLEMENT accordée par iOS (ioBufferDuration) ; WebKit peut décider de la garder à 128 échantillons.
    private func applyBuffer(force: Bool = false) {
        let av = AVAudioSession.sharedInstance()
        // [DVS · TAMPON] pendant le vinyle, le tampon est CELUI DU VINYLE (5 / 10 / 20 ms, défaut 10), et on ne coupe
        // jamais le moteur natif : setActive(false) déclencherait AVAudioEngineConfigurationChange et une relance en boucle.
        // applyBuffer() ne doit plus ignorer le réglage tant que tcEngine existe.
        if tcEngine != nil {
            if micActif { return }
            try? av.setPreferredIOBufferDuration(dvsBuffer)
            return
        }
        guard wantedBuffer > 0 else { return }
        if micActif {   // [FREDONNE] ne jamais désactiver la session pendant une prise : cela remet l'entrée à zéro
            if wantedBuffer > 0 { try? av.setPreferredIOBufferDuration(wantedBuffer) }
            return
        }
        if !force {
            let got = av.ioBufferDuration
            if got > wantedBuffer * 0.9 && got < wantedBuffer * 1.1 { return }   // déjà accordé : ne pas relancer WebKit
        }
        try? av.setPreferredIOBufferDuration(wantedBuffer)
    }

    @objc private func audioInterrupted(_ n: Notification) {
        let raw = (n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt) ?? 0
        if AVAudioSession.InterruptionType(rawValue: raw) == .ended {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { self.applyBuffer() }
        }
    }

    // [SESSION] catégorie « playback » : le son reste audible avec le commutateur silencieux.
    // Le WebView iOS peut la remettre en SoloAmbient au lancement ou après une reprise : la page la réaffirme
    // avant chaque lecture. On ne touche à rien pendant une entrée micro (FREDONNE) ou le vinyle.
    @objc func sessionPlayback(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.poserSessionLecture()
            call.resolve(["categorie": AVAudioSession.sharedInstance().category.rawValue])
        }
    }

    private func poserSessionLecture() {
        let av = AVAudioSession.sharedInstance()
        // [DVS · SESSION] pendant le vinyle (tcWanted, même entre deux ouvertures du moteur), le natif est seul maître de la catégorie.
        guard tcEngine == nil, !tcWanted, !micActif else { return }
        if av.category != .playback {
            try? av.setCategory(.playback, mode: .default, options: [.mixWithOthers])
        }
        try? av.setActive(true)
    }

    // [FREDONNE] prise au micro externe : le verrou d'entrée est décrit plus bas. « entreeExterne » reste pour
    // les pages d'une ancienne version de l'app : elle choisit automatiquement le meilleur appareil externe.
    @objc func entreeExterne(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            self.micActif = on
            self.micNom = nil
            self.micType = nil
            self.micExterne = on
            self.micRepli = false
            self.micFige = false
            if on { self.armerMicro() } else { self.desarmMicro() }
            let av = AVAudioSession.sharedInstance()
            call.resolve([
                "entrees": self.listePorts(av.availableInputs ?? []),
                "entree": av.currentRoute.inputs.map { $0.portName }.joined(separator: ", "),
                "ok": self.micRouteOk()
            ])
        }
    }

    // [FREDONNE] choix précis de l'entrée (nom du port iOS, ou AUTO). La page appelle cette méthode AVANT
    // getUserMedia, puis de nouveau après, et le verrou se réaffirme tout seul pendant la prise.
    @objc func entreeChoisie(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        let auto = call.getBool("auto") ?? false
        let nom = (call.getString("nom") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let type = (call.getString("type") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        DispatchQueue.main.async {
            self.micActif = on
            self.micNom = (on && !auto && !nom.isEmpty) ? nom : nil
            self.micType = (on && !auto && !type.isEmpty) ? type : nil
            self.micExterne = on
            self.micRepli = false
            self.micFige = false
            if on { self.armerMicro() } else { self.desarmMicro() }
            // [REPLI] l'entrée mémorisée par la page n'existe plus (lavalier débranché) : on ne la cherche pas
            // pendant tout le reste de la session, on repasse au micro de l'iPad et on prévient la page.
            if on && self.verifierEntree() { self.annoncerMicro(perdu: true) }
            call.resolve(self.etatMicro(AVAudioSession.sharedInstance()))
        }
    }

    @objc func entreeEtat(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(self.etatMicro(AVAudioSession.sharedInstance()))
        }
    }

    private func etatMicro(_ av: AVAudioSession) -> [String: Any] {
        [
            "actif": micActif,
            "ok": micRouteOk(),
            "voulu": micNom ?? "AUTO",
            "entree": av.currentRoute.inputs.map { $0.portName }.joined(separator: ", "),
            "externe": av.currentRoute.inputs.contains { self.estExterne($0.portType) },
            "repli": micRepli,
            "entrees": listePorts(av.availableInputs ?? []),
            "categorie": av.category.rawValue
        ]
    }

    private func listePorts(_ list: [AVAudioSessionPortDescription]) -> [[String: String]] {
        list.map { ["type": $0.portType.rawValue, "name": $0.portName] }
    }

    // ============ [FREDONNE] VERROU D'ENTRÉE ============
    // iOS ne sait pas garder « entrée externe + haut-parleur » : dès que la sortie est le haut-parleur, l'entrée
    // repasse au micro interne. On ne force donc JAMAIS le haut-parleur pendant une prise ; on laisse la sortie
    // suivre l'entrée (un dongle Lightning/Bluetooth a sa propre sortie, comme le fait Voice Memos).
    // [BLUETOOTH] pose la catégorie playAndRecord AVEC les options Bluetooth (HFP + A2DP) et l'active.
    // WebKit (ou la page via navigator.audioSession) a pu laisser la session en playAndRecord SANS
    // allowBluetoothA2DP : on la repose toujours, sinon la sortie Bluetooth est coupée, ou l'entrée
    // introuvable, pendant la prise.
    private func poserCategorieMicro(_ av: AVAudioSession) {
        try? av.setCategory(.playAndRecord, mode: .default,
                            options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP, .mixWithOthers])
        try? av.setActive(true)
    }
    private func armerMicro() {
        let av = AVAudioSession.sharedInstance()
        poserCategorieMicro(av)
        _ = appliquerMicro()
        micVerifs = 0
        micTimer?.cancel()
        let t = DispatchSource.makeTimerSource(queue: DispatchQueue.main)
        t.schedule(deadline: .now() + .milliseconds(150), repeating: .milliseconds(400))
        t.setEventHandler { [weak self] in
            guard let self = self, self.micActif else { return }
            let session = AVAudioSession.sharedInstance()
            // WebKit a pu reposer playAndRecord sans les options Bluetooth, ou repasser en playback :
            // on réaffirme notre catégorie (sans toucher à l'entrée pendant une prise en cours).
            if session.category != .playAndRecord || (!self.micFige && self.micVerifs < 4) {
                self.poserCategorieMicro(session)
            }
            self.micVerifs += 1
            guard session.category == .playAndRecord else { return }
            if !self.micRouteOk() {
                // [REPLI] le dongle a disparu : on lâche le verrou et on laisse le micro de l'iPad prendre la main.
                if self.verifierEntree() { self.annoncerMicro(perdu: true) }
                _ = self.appliquerMicro()
            }
        }
        t.resume()
        micTimer = t
    }

    private func desarmMicro() {
        micActif = false
        micTimer?.cancel(); micTimer = nil
        micNom = nil; micType = nil
        micRepli = false; micFige = false
    }

    @discardableResult
    private func appliquerMicro() -> Bool {
        guard micActif else { return false }
        let av = AVAudioSession.sharedInstance()
        guard av.category == .playAndRecord else { return false }
        // prise en cours : l'entrée ne doit pas changer sous l'AVAudioRecorder (le dongle rebranché attend la suivante)
        if micFige { return !av.currentRoute.inputs.isEmpty }
        if let port = portMicro(av) {
            if av.preferredInput?.uid != port.uid { try? av.setPreferredInput(port) }
            // [BLUETOOTH] setPreferredInput(HFP) amène la sortie sur le casque HFP ; forcer le haut-parleur ici
            // (overrideOutputAudioPort) ferait revenir iOS sur le micro interne.
            return av.currentRoute.inputs.contains { $0.uid == port.uid }
        }
        // AUTO sans appareil externe : le micro de l'iPad est la bonne entrée. On relâche un ancien verrou
        // (sinon iOS garde une préférence morte après le débranchement du lavalier), et on le désigne
        // explicitement pour qu'une sortie Bluetooth A2DP garde bien une entrée (le micro de l'iPad).
        if let p = av.availableInputs?.first(where: { $0.portType == .builtInMic }) {
            if av.preferredInput?.uid != p.uid { try? av.setPreferredInput(p) }
            return av.currentRoute.inputs.contains { $0.uid == p.uid }
        }
        if av.preferredInput != nil { try? av.setPreferredInput(nil) }
        return !av.currentRoute.inputs.isEmpty
    }

    private func estExterne(_ type: AVAudioSession.Port) -> Bool {
        type == .usbAudio || type == .bluetoothHFP || type == .bluetoothLE || type == .headsetMic || type == .lineIn
    }

    // un libellé qui désigne le micro de l'iPad : le portName iOS peut différer du libellé WebKit.
    private func nomInterne(_ nom: String) -> Bool {
        let bas = nom.lowercased()
        return bas.contains("ipad") || bas.contains("iphone") || bas.contains("built-in") || bas.contains("intégr") || bas.contains("internal")
    }

    private func portMicro(_ av: AVAudioSession) -> AVAudioSessionPortDescription? {
        let dispo = av.availableInputs ?? []
        if let nom = micNom {
            if let p = dispo.first(where: { $0.portName.compare(nom, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }) { return p }
            if let p = dispo.first(where: { $0.portName.range(of: nom, options: [.caseInsensitive, .diacriticInsensitive]) != nil }) { return p }
            if let type = micType, let p = dispo.first(where: { $0.portType.rawValue == type }) { return p }
            // le libellé WebKit peut différer du portName iOS : s'il n'y a QU'UN appareil externe, c'est forcément lui.
            let interne = nomInterne(nom)
            let externes = dispo.filter { $0.portType == .usbAudio || $0.portType == .bluetoothHFP || $0.portType == .bluetoothLE || $0.portType == .headsetMic || $0.portType == .lineIn }
            if interne { return dispo.first(where: { $0.portType == .builtInMic }) }
            if externes.count == 1 { return externes[0] }
            return nil   // choix précis : ne pas prendre un autre appareil à sa place
        }
        // AUTO : le dongle USB d'abord (lavalier, carte son), sinon un micro externe classique.
        if let p = dispo.first(where: { $0.portType == .usbAudio }) { return p }
        // [BLUETOOTH] quand la sortie est déjà un casque/enceinte Bluetooth A2DP, prendre un micro Bluetooth HFP
        // ferait basculer toute la sortie en HFP (voix téléphonique), et sur certains appareils il n'y a plus
        // d'entrée du tout : on garde le micro de l'iPad pour que le son reste en Bluetooth et que le micro marche.
        // Un micro Bluetooth choisi à la main dans ENTRÉE reste prioritaire (branche micNom ci-dessus).
        let sortieBT = av.currentRoute.outputs.contains { $0.portType == .bluetoothA2DP || $0.portType == .bluetoothLE }
        if sortieBT, let p = dispo.first(where: { $0.portType == .builtInMic }) { return p }
        return dispo.first(where: { $0.portType == .bluetoothHFP || $0.portType == .bluetoothLE || $0.portType == .headsetMic || $0.portType == .lineIn })
    }

    private func micRouteOk() -> Bool {
        guard micActif else { return false }
        let av = AVAudioSession.sharedInstance()
        guard av.category == .playAndRecord else { return false }
        if micNom != nil {
            guard let p = portMicro(av) else { return false }
            return av.currentRoute.inputs.contains { $0.uid == p.uid }
        }
        // AUTO : le micro externe s'il y en a un ; sinon le micro de l'iPad est une entrée valable
        // (c'est le repli normal quand le lavalier est débranché, pas une erreur).
        if let p = portMicro(av) { return av.currentRoute.inputs.contains { $0.uid == p.uid } }
        return !av.currentRoute.inputs.isEmpty
    }

    // [FREDONNE] l'entrée choisie n'est plus présentée par iOS (lavalier débranché) : on repasse en AUTO, donc au
    // micro de l'iPad. Renvoie vrai si le verrou vient d'être lâché (pour prévenir la page une seule fois).
    @discardableResult
    private func verifierEntree() -> Bool {
        guard micActif else { return false }
        guard micNom != nil || micType != nil else { return false }
        let av = AVAudioSession.sharedInstance()
        let dispo = av.availableInputs ?? []
        guard !dispo.isEmpty else { return false }   // route pas encore stable : ne pas conclure
        guard portMicro(av) == nil else { return false }
        micNom = nil
        micType = nil
        micRepli = true
        try? av.setPreferredInput(nil)
        return true
    }

    // état « micro » poussé à la page quand la route change (débranchement, rebranchement) : elle met à jour
    // l'étiquette de l'onglet MICRO et remet son choix sur AUTO sans attendre le prochain TESTER/ENREGISTRER.
    private func annoncerMicro(perdu: Bool) {
        let av = AVAudioSession.sharedInstance()
        notifyListeners("micRoute", data: [
            "actif": micActif,
            "entree": av.currentRoute.inputs.map { $0.portName }.joined(separator: ", "),
            "externe": av.currentRoute.inputs.contains { self.estExterne($0.portType) },
            "voulu": micNom ?? "AUTO",
            "repli": micRepli,
            "perdu": perdu
        ])
    }

    // ============ [FREDONNE] ENREGISTREMENT NATIF DE LA PRISE ============
    // WebKit peut annoncer le bon micro et capturer celui de l'iPad (bug 211192, toujours ouvert sur iPadOS 18) :
    // la prise est donc enregistrée par AVAudioRecorder sur le port verrouillé, puis renvoyée en WAV à la page.
    @objc func micStart(_ call: CAPPluginCall) {
        let nom = (call.getString("nom") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let auto = call.getBool("auto") ?? false
        let sec = max(0.5, min(60, call.getDouble("sec") ?? 10))
        DispatchQueue.main.async {
            self.micActif = true
            self.micNom = (!auto && !nom.isEmpty) ? nom : nil
            self.micType = nil
            self.micExterne = true
            self.micRepli = false
            self.micFige = false
            self.armerMicro()
            let session = AVAudioSession.sharedInstance()
            // [REPLI] le lavalier a été débranché depuis le dernier choix : on enregistre avec le micro de
            // l'iPad au lieu de refuser la prise. La page reçoit « repli » et remet son choix sur AUTO.
            if self.verifierEntree() {
                _ = self.appliquerMicro()
                self.annoncerMicro(perdu: true)
            }
            guard session.category == .playAndRecord, !session.currentRoute.inputs.isEmpty else {
                let dispo = (session.availableInputs ?? []).map { $0.portName + " (" + $0.portType.rawValue + ")" }.joined(separator: " · ")
                call.reject("MICRO INDISPONIBLE · VÉRIFIEZ L’AUTORISATION (RÉGLAGES › TAMBOUR)"
                            + (dispo.isEmpty ? "" : " · DISPO : " + dispo)); return
            }
            self.enregistreur?.stop()
            self.enregistreur = nil
            self.arreterNiveauMicro()
            // une prise précédente abandonnée (micro retiré pendant un test) ne doit pas laisser de WAV temporaire
            if let ancien = self.enregistreurFichier { try? FileManager.default.removeItem(at: ancien) }
            self.enregistreurFichier = nil
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("fredonne-\(UUID().uuidString).wav")
            guard let r = self.nouvelEnregistreur(url) else {
                call.reject("ENREGISTREMENT NATIF IMPOSSIBLE"); return
            }
            self.enregistreur = r
            self.micFige = true   // l'entrée est arrêtée pour toute la prise
            self.enregistreurFichier = url
            self.pcmDebut = -1
            self.pcmLu = 0
            self.demarrerNiveauMicro()
            // la prise s'arrête seule à la fin ; la page lit le fichier un peu après (micStop)
            DispatchQueue.main.asyncAfter(deadline: .now() + sec) { [weak self] in
                guard let self = self, self.enregistreur === r else { return }
                r.stop()
                self.enregistreur = nil
                self.micFige = false
                self.arreterNiveauMicro()
                self.notifyListeners("micFini", data: ["ok": true])
            }
            call.resolve(["ok": true, "sr": 24000, "sec": sec,
                          "entree": session.currentRoute.inputs.map { $0.portName }.joined(separator: ", "),
                          "externe": session.currentRoute.inputs.contains { self.estExterne($0.portType) },
                          "repli": self.micRepli,
                          "voulu": self.micNom ?? "AUTO"])
        }
    }

    private func nouvelEnregistreur(_ url: URL) -> AVAudioRecorder? {
        // 24 kHz mono 16 bits : suffisant pour la voix et les percussions, deux fois plus léger à renvoyer en base64.
        for sr in [24000.0, 44100.0] {
            let reglages: [String: Any] = [
                AVFormatIDKey: Int(kAudioFormatLinearPCM),
                AVSampleRateKey: sr,
                AVNumberOfChannelsKey: 1,
                AVLinearPCMBitDepthKey: 16,
                AVLinearPCMIsFloatKey: false,
                AVLinearPCMIsBigEndianKey: false,
                AVLinearPCMIsNonInterleaved: false
            ]
            if let r = try? AVAudioRecorder(url: url, settings: reglages) {
                r.isMeteringEnabled = true
                if r.prepareToRecord(), r.record() { return r }
            }
        }
        return nil
    }

    @objc func micStop(_ call: CAPPluginCall) {
        let garder = call.getBool("garder") ?? true
        DispatchQueue.main.async {
            let session = AVAudioSession.sharedInstance()
            self.enregistreur?.stop()
            self.enregistreur = nil
            self.micFige = false
            self.arreterNiveauMicro()
            var res: [String: Any] = [
                "entree": session.currentRoute.inputs.map { $0.portName }.joined(separator: ", "),
                "externe": session.currentRoute.inputs.contains { self.estExterne($0.portType) },
                "repli": self.micRepli,
                "voulu": self.micNom ?? "AUTO"
            ]
            guard let url = self.enregistreurFichier else {
                res["ok"] = false; res["data"] = ""
                call.resolve(res); return
            }
            self.enregistreurFichier = nil
            let data = garder ? ((try? Data(contentsOf: url))?.base64EncodedString() ?? "") : ""
            try? FileManager.default.removeItem(at: url)
            res["ok"] = garder ? !data.isEmpty : true
            res["data"] = data
            call.resolve(res)
        }
    }

    private func demarrerNiveauMicro() {
        enregistreurNiveau?.cancel()
        let t = DispatchSource.makeTimerSource(queue: DispatchQueue.main)
        t.schedule(deadline: .now() + .milliseconds(80), repeating: .milliseconds(100))
        t.setEventHandler { [weak self] in
            guard let self = self, let r = self.enregistreur else { return }
            // arrêt non demandé (lavalier retiré, interruption) : on le signale pour que la page finalise la
            // prise ou relance le test sur le micro de l'iPad, au lieu de laisser un vumètre à zéro.
            if !r.isRecording {
                self.enregistreur = nil
                self.micFige = false
                self.arreterNiveauMicro()
                _ = self.verifierEntree()
                self.annoncerMicro(perdu: true)
                self.notifyListeners("micFini", data: ["ok": true, "perdu": true])
                return
            }
            r.updateMeters()
            let n = pow(10.0, Double(r.averagePower(forChannel: 0)) / 20.0)
            let c = pow(10.0, Double(r.peakPower(forChannel: 0)) / 20.0)
            var data: [String: Any] = ["niveau": n, "crete": c]
            // [COURBE] on envoie aussi les nouveaux échantillons PCM : la page trace la hauteur pendant la prise
            // native, sans repasser par WebKit (qui capte le mauvais micro sur iPad).
            if let pcm = self.lirePcm() {
                data["pcm"] = pcm
                data["sr"] = 24000
            }
            self.notifyListeners("micNiveau", data: data)
        }
        t.resume()
        enregistreurNiveau = t
    }

    // [FREDONNE · COURBE] relit la fin du WAV en cours et rend les nouveaux échantillons PCM en base64.
    // L'en-tête RIFF est repéré une fois (« data » + taille sur 4 octets) ; on ne renvoie que des paires d'octets.
    private func lirePcm() -> String? {
        guard let url = enregistreurFichier, let d = try? Data(contentsOf: url), d.count > 44 else { return nil }
        if pcmDebut < 0 {
            let sig = Data("data".utf8)
            let fin = min(d.count, 65536)
            guard fin > 16, let r = d.range(of: sig, options: [], in: 12..<fin) else { return nil }
            pcmDebut = r.upperBound + 4            // « data », taille du chunk (4 octets), puis les échantillons
            pcmLu = pcmDebut
        }
        let dispo = d.count - pcmLu
        let n = (dispo / 2) * 2
        guard n > 0 else { return nil }
        let pcm = d.subdata(in: pcmLu..<(pcmLu + n))
        pcmLu += n
        return pcm.base64EncodedString()
    }

    private func arreterNiveauMicro() {
        enregistreurNiveau?.cancel()
        enregistreurNiveau = nil
    }

    // écran gardé allumé tant que l'app est ouverte (la veille de l'iPad arrête le jeu) ; RÉGLAGES › AUDIO › ÉCRAN ALLUMÉ
    @objc func veille(_ call: CAPPluginCall) {
        let bloquee = call.getBool("bloquee") ?? true
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = bloquee
            call.resolve()
        }
    }

    // [DÉVELOPPEUR] l'appareil et la session audio réelle (tampon, fréquence, sorties), pour les rapports de test
    @objc func devInfo(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var u = utsname()
            uname(&u)
            let modele = Mirror(reflecting: u.machine).children.reduce("") { acc, e in
                guard let v = e.value as? Int8, v != 0 else { return acc }
                return acc + String(UnicodeScalar(UInt8(bitPattern: v)))
            }
            let av = AVAudioSession.sharedInstance(), pi = ProcessInfo.processInfo
            call.resolve([
                "modele": modele,
                "systeme": UIDevice.current.systemName + " " + UIDevice.current.systemVersion,
                "memoireMo": Int(pi.physicalMemory / 1_048_576),
                "coeurs": pi.activeProcessorCount,
                "thermique": ["normal", "chaud", "très chaud", "critique"][min(3, pi.thermalState.rawValue)],
                "economieEnergie": pi.isLowPowerModeEnabled,
                "frequenceMaterielle": av.sampleRate,
                "tamponMs": av.ioBufferDuration * 1000,
                "latenceSortieMs": av.outputLatency * 1000,
                "categorie": av.category.rawValue,
                "mode": av.mode.rawValue,
                "sorties": av.currentRoute.outputs.map { $0.portType.rawValue + " · " + $0.portName },
                "entrees": av.currentRoute.inputs.map { $0.portType.rawValue + " · " + $0.portName }
            ])
        }
    }

    // [MODULE DJ] session de départ du DJ ; la page la change ensuite : « playback » au repos, « play-and-record » quand l'entrée vinyle sert
    // rec = false : lecture seule, micro fermé (iOS 15 : la page ne sait pas remettre « playback » ; le vinyle rouvrira l'entrée)
    @objc func djSession(_ call: CAPPluginCall) {
        let rec = call.getBool("rec") ?? true
        DispatchQueue.main.async {
            let av = AVAudioSession.sharedInstance()
            if rec { try? av.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP, .mixWithOthers]) }
            else { try? av.setCategory(.playback, mode: .default, options: [.mixWithOthers]) }
            try? av.setActive(true)
            self.scheduleRoute()
            call.resolve()
        }
    }

    // on n'agit qu'à l'arrivée ou au départ d'un appareil ; un changement de catégorie (provoqué par la page ou par nous)
    // ne re-annonce pas « usb » : l'état renvoyé dépendait de la route que notre override venait de changer (boucle).
    // Le chemin vinyle garde sa réévaluation de route (scheduleRoute), et le tampon est redemandé tôt puis re-vérifié.
    @objc private func audioRouteChanged(_ n: Notification) {
        let raw = (n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt) ?? 0
        let reason = AVAudioSession.RouteChangeReason(rawValue: raw) ?? .unknown
        // [FREDONNE] un changement de route (branchement, catégorie, reprise) remet preferredInput à zéro :
        // on réaffirme le verrou tout de suite, puis une fois de plus après la reconfiguration de WebKit.
        DispatchQueue.main.async {
            guard self.micActif else { return }
            // [REPLI] l'appareil verrouillé vient d'être retiré (lavalier débranché) : on lâche le verrou pour que
            // le micro de l'iPad prenne la main, et on prévient la page (étiquette + choix remis sur AUTO).
            if reason == .oldDeviceUnavailable {
                let perdu = self.verifierEntree()
                self.annoncerMicro(perdu: perdu)
            }
            _ = self.appliquerMicro()
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { if self.micActif { _ = self.appliquerMicro() } }
        }
        if reason == .newDeviceAvailable || reason == .oldDeviceUnavailable {
            spkFail = false
            // [DVS · SORTIE] un rebranchement doit refaire l'essai de sortie iPad : sinon un refus acquis restait
            // définitif (sortieIpadRefusee ne retombait qu'à tcStop) et le son restait sur la platine après rebranchement.
            sortieIpadForcee = false; sortieIpadEssai = false; sortieIpadRefusee = false
            DispatchQueue.main.async { self.notifyListeners("usb", data: ["on": self.usbPresent()]) }
            scheduleRoute()
            // [TAMPON] on ne redemande le tampon qu'à l'arrivée ou au départ d'un appareil. Un changement de catégorie
            // (WebView, sessionPlayback, micro) ne doit pas relancer WebKit pendant la lecture.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.applyBuffer() }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8)  { self.applyBuffer() }
        } else if reason == .categoryChange {
            scheduleRoute()
        }
        // [DVS · ENTRÉE USB] toute raison de changement de route (override, catégorie, appareil, configuration) :
        // on réaffirme l'entrée USB aussitôt que possible pendant le timecode (le routePending de scheduleRoute déduplique).
        if tcWanted { scheduleRoute() }
        // [LATENCE · DVS · SORTIE] la sortie a changé : la page rafraîchit la latence, le Bluetooth, et l'état
        // « SORTIE SUR LA PLATINE » (entrée USB + sortie restée sur la platine alors que l'iPad la refuserait).
        DispatchQueue.main.async {
            self.notifyListeners("audioRoute", data: self.etatRoute())
        }
    }

    // [DVS · SORTIE] état de routage lisible par la page : d'où vient l'entrée, où part la sortie, tampon accordé.
    // « sortieSurPlatine » = le son de TAMBOUR est envoyé à la platine / carte USB (pas au haut-parleur de l'iPad) :
    // l'interface doit l'afficher clairement (SORTIE SUR LA PLATINE) au lieu de rester muette.
    private func etatRoute() -> [String: Any] {
        let av = AVAudioSession.sharedInstance()
        func ports(_ list: [AVAudioSessionPortDescription]) -> [[String: String]] {
            return list.map { p in ["type": p.portType.rawValue, "name": p.portName] }
        }
        return [
            "category": av.category.rawValue,
            "mode": av.mode.rawValue,
            "options": av.categoryOptions.rawValue,
            "inputs": ports(av.currentRoute.inputs),
            "outputs": ports(av.currentRoute.outputs),
            "available": ports(av.availableInputs ?? []),
            "entreeUsbActive": av.currentRoute.inputs.contains { $0.portType == .usbAudio },
            "preferredInput": av.preferredInput?.portName ?? "",
            "preferredInputType": av.preferredInput?.portType.rawValue ?? "",
            "speakerRefused": spkFail,
            "sortieIpadForcee": sortieIpadForcee,
            "sortieIpadRefusee": sortieIpadRefusee || dvsSansHautParleur,
            "sortieSurPlatine": deckOut(),
            "tamponMs": av.ioBufferDuration * 1000,
            "frequence": av.sampleRate,
            "dvsBufferMs": dvsBuffer * 1000,
            "wantedBufferMs": wantedBuffer * 1000,
            "latenceSortieMs": av.outputLatency * 1000,
            "bluetooth": sortieBluetooth(av)
        ]
    }

    // regroupé et appliqué un peu après : WebKit règle d'abord sa propre session (ouverture de l'entrée), on passe derrière lui
    private func scheduleRoute() {
        DispatchQueue.main.async {
            if self.routePending { return }
            self.routePending = true
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.routePending = false; self.applyRoute() }
        }
    }

    // sortie de la platine : iOS l'annonce en « USB », ou en « casque » / « sortie ligne » quand la carte son de la platine
    // se déclare ainsi. On ne retient QUE le port dont le nom correspond à celui de l'entrée USB : un casque filaire
    // de l'utilisateur n'est pas la platine (sinon on forçait le haut-parleur pendant qu'il écoute son casque).
    private func deckOut() -> Bool {
        let av = AVAudioSession.sharedInstance()
        guard let usbIn = av.availableInputs?.first(where: { $0.portType == .usbAudio }) else { return false }
        return av.currentRoute.outputs.contains { o in
            if o.portType == .usbAudio { return true }
            return (o.portType == .headphones || o.portType == .lineOut) && o.portName == usbIn.portName
        }
    }

    // [DVS · BRANCHEMENT] présence d'un périphérique audio USB, même quand l'app est en catégorie « playback »
    // (cas normal hors vinyle) : availableInputs est alors vide, mais le périphérique USB apparaît dans
    // currentRoute.outputs. Sans cette lecture, brancher la platine ne déclenchait rien tant que l'entrée n'était
    // pas ouverte à la main. La page ne change désormais de session qu'après le OUI de l'utilisateur.
    private func usbPresent() -> Bool {
        let av = AVAudioSession.sharedInstance()
        return av.currentRoute.inputs.contains { $0.portType == .usbAudio }
            || (av.availableInputs?.contains { $0.portType == .usbAudio } ?? false)
            || av.currentRoute.outputs.contains { $0.portType == .usbAudio }
    }

    // platine USB branchée : iOS envoie aussi le son vers elle (elle a une sortie), d'où le son coupé. En « play-and-record »
    // (la page y passe dès qu'un appareil USB est là), on ramène la sortie sur le haut-parleur :
    //  • platine non lue : haut-parleur forcé, SAUF si iOS engage le micro intégré (traitement « voix » sur la sortie : on revient) ;
    //  • platine lue (timecode) : l'entrée USB reste le timecode et la sortie doit être le casque / haut-parleur de l'iPad
    //    (voir configurerVinyle : defaultToSpeaker réaffirmé, puis override speaker vérifié si iOS gardait la sortie USB).
    private func applyRoute() {
        let av = AVAudioSession.sharedInstance()
        // [DVS · ENTRÉE USB] tcOpen conduit la bascule USB : ne rien réaffirmer pendant qu'il attend la route réelle.
        // Un setPreferredInput(nil) → USB à ce moment-là remettait le compteur à zéro et la bascule n'aboutissait jamais.
        if tcEntreeEnCours { return }
        if micActif { _ = appliquerMicro(); return }   // [FREDONNE] l'entrée verrouillée est prioritaire, pas de haut-parleur forcé
        if tcWanted {
            // [VINYLE · SORTIE IPAD] on laisse la catégorie posée par WebKit (play-and-record) et on règle seulement
            // l'entrée USB / la sortie (voir configurerVinyle), sans reposer setCategory(.measurement) par-dessus.
            _ = configurerVinyle(av)
            return
        }
        guard av.category == .playAndRecord else { return }
        let usbIn = av.availableInputs?.first(where: { $0.portType == .usbAudio })
        let usbOut = deckOut()
        if micExterne {
            // vinyle lu (ou prise FREDONNE au micro externe) : iOS lie le haut-parleur au micro de l'iPad (forcer le haut-parleur
            // = son pris au micro de l'iPad). L'entrée reste sur l'appareil externe, la sortie suit iOS (sa prise casque).
            let ext = usbIn ?? (micExterne ? av.availableInputs?.first(where: { $0.portType == .bluetoothHFP || $0.portType == .bluetoothLE || $0.portType == .headsetMic }) : nil)
            if let p = ext, av.preferredInput?.uid != p.uid { try? av.setPreferredInput(p) }
            try? av.overrideOutputAudioPort(.none)
        } else if usbOut {
            // [VOIX] forcer le haut-parleur peut engager le micro intégré (entrée + sortie « voix » → AGC/écho sur la sortie,
            // son pompé/craqué). On ne force que si l'entrée n'est pas le micro intégré, et on revient sinon.
            try? av.overrideOutputAudioPort(.speaker)
            if av.currentRoute.inputs.contains(where: { $0.portType == .builtInMic }) {
                try? av.overrideOutputAudioPort(.none)
            }
        } else if !usbPresent() {
            try? av.overrideOutputAudioPort(.none)
        }
    }

    private func checkRoute() {
        let av = AVAudioSession.sharedInstance()
        guard tcWanted, !spkFail else { return }
        if !av.currentRoute.inputs.contains(where: { $0.portType == .usbAudio }) {
            spkFail = true
            try? av.overrideOutputAudioPort(.none)
            if let p = av.availableInputs?.first(where: { $0.portType == .usbAudio }) { try? av.setPreferredInput(p) }
        }
    }

    // [DVS · ENTRÉE USB] On n'appelle PLUS overrideOutputAudioPort(.speaker) pendant le timecode : sur iPad, forcer le
    // haut-parleur en playAndRecord impose le micro intégré, et c'est ce micro qui pilotait le vinyle au sifflement.
    // On réaffirme seulement l'entrée USB après chaque changement de route. Si iOS garde la sortie sur la platine,
    // l'interface l'affiche (SORTIE SUR LA PLATINE) : il faut alors des enceintes sur la platine, un casque ou une
    // interface audio USB, pas un override du haut-parleur.
    //
    // [DVS · ENTRÉE USB] Réaffirme le port USB et dit si la route RÉELLE est l'USB (pas seulement preferredInput).
    // « forcer » n'est utilisé qu'APRÈS avoir laissé iOS basculer : quand preferredInput vaut déjà USB mais que la route
    // est restée sur le micro, on relâche puis on redemande l'USB UNE fois. Appelé à chaque tour de veille (250 ms),
    // ce couple nil → USB annulait la bascule en cours : c'est lui qui laissait le micro de l'iPad actif.
    @discardableResult
    private func reaffirmerEntreeUSB(forcer: Bool = false) -> Bool {
        let av = AVAudioSession.sharedInstance()
        guard let usb = av.availableInputs?.first(where: { $0.portType == .usbAudio }) else { return false }
        if av.currentRoute.inputs.contains(where: { $0.portType == .usbAudio }) { return true }
        if av.preferredInput?.uid != usb.uid {
            try? av.setPreferredInput(usb)          // préférence perdue : on la remet, sans toucher à une bascule en cours
        } else if forcer {
            try? av.setPreferredInput(nil)          // déjà demandé USB mais bloqué : relâcher une seule fois…
            try? av.setPreferredInput(usb)          // …puis redemander
        }
        return av.currentRoute.inputs.contains { $0.portType == .usbAudio }
    }

    private func configurerVinyle(_ av: AVAudioSession) -> Bool {
        // [DVS · SORTIE IPAD] defaultToSpeaker est tenté d’abord (son sur l’iPad). S’il empêche l’entrée USB,
        // dvsSansHautParleur est vrai et on le retire : l’entrée USB passe, la sortie suit le périphérique USB.
        let veutSpeaker = !dvsSansHautParleur
        let options: AVAudioSession.CategoryOptions = veutSpeaker
            ? [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers]
            : [.allowBluetoothA2DP, .mixWithOthers]
        if av.category != .playAndRecord || av.mode != .measurement || av.categoryOptions.contains(.defaultToSpeaker) != veutSpeaker {
            do { try av.setCategory(.playAndRecord, mode: .measurement, options: options) } catch { return false }
            try? av.setActive(true)
        }
        return reaffirmerEntreeUSB()
    }

    @objc func usbState(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["on": self.usbPresent(), "speakerRefused": self.spkFail]) }
    }

    // [DVS · MICRO] Comme le dit l’aide Serato : l’accès « microphone » exigé par le système couvre TOUTE entrée audio,
    // y compris la platine USB. Sans lui, aucun timecode n’arrive ; le voyant orange est normal et ne signifie pas que
    // le micro intégré est utilisé. On vérifie donc l’autorisation avant d’ouvrir l’entrée (et on la demande après le OUI).
    private func etatPermissionMicro() -> String {
        if #available(iOS 17.0, *) {
            switch AVAudioApplication.shared.recordPermission {
            case .granted: return "granted"
            case .denied: return "denied"
            default: return "undetermined"
            }
        } else {
            switch AVAudioSession.sharedInstance().recordPermission {
            case .granted: return "granted"
            case .denied: return "denied"
            default: return "undetermined"
            }
        }
    }

    @objc func permissionMicro(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["etat": self.etatPermissionMicro()]) }
    }

    @objc func demanderPermissionMicro(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.etatPermissionMicro() != "undetermined" { call.resolve(["etat": self.etatPermissionMicro()]); return }
            if #available(iOS 17.0, *) {
                AVAudioApplication.requestRecordPermission { [weak self] accorde in
                    DispatchQueue.main.async {
                        self?.permissionMicroReponse = accorde
                        call.resolve(["etat": self?.etatPermissionMicro() ?? (accorde ? "granted" : "denied"), "accorde": accorde])
                    }
                }
            } else {
                AVAudioSession.sharedInstance().requestRecordPermission { [weak self] accorde in
                    DispatchQueue.main.async {
                        self?.permissionMicroReponse = accorde
                        call.resolve(["etat": self?.etatPermissionMicro() ?? (accorde ? "granted" : "denied"), "accorde": accorde])
                    }
                }
            }
        }
    }

    // [DVS · iPADOS 26] Depuis iPadOS 26, le système gère aussi l'entrée audio par app (Centre de contrôle → TAMBOUR →
    // Entrée audio) et setPreferredInput peut être ignoré. On présente alors le sélecteur officiel AVInputPickerInteraction
    // (AVKit) : l'utilisateur touche la platine USB, iOS applique la route, puis la page relance l'ouverture.
    @objc func choisirEntree(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if #available(iOS 26.0, *) {
                guard let vc = self.bridge?.viewController else { call.reject("FENÊTRE DE L’APP INTROUVABLE"); return }
                let av = AVAudioSession.sharedInstance()
                // Le sélecteur n'affiche des entrées que si la session peut enregistrer (pas en « playback »).
                if av.category != .playAndRecord || av.mode != .measurement || av.categoryOptions.contains(.defaultToSpeaker) {
                    try? av.setCategory(.playAndRecord, mode: .measurement, options: [.allowBluetoothA2DP, .mixWithOthers])
                    try? av.setActive(true)
                }
                let inter = AVInputPickerInteraction(audioSession: av)
                vc.view.addInteraction(inter)
                self.selecteurEntree = inter
                inter.present()
                call.resolve(["ok": true])
            } else {
                call.reject("SÉLECTEUR D’ENTRÉE SYSTÈME : iPADOS 26 REQUIS")
            }
        }
    }

    // route audio du moment, pour la fenêtre ENTRÉE (diagnostic platine USB) et le bandeau SORTIE SUR LA PLATINE
    @objc func audioRoute(_ call: CAPPluginCall) {
        call.resolve(etatRoute())
    }

    private func ensure() -> ABLLinkRef {
        if let l = link { return l }
        let l = ABLLinkNew(120)!
        link = l
        return l
    }

    // heure « maintenant » au sens de Link : hostTimeAtOutput (l'heure à laquelle le son atteint la sortie audio).
    // La page compare la phase Link au transport À L'HEURE DE RENDU : sans ajouter la latence de sortie et le tampon
    // d'E/S, TAMBOUR joue en retard de cette latence par rapport aux autres appareils Link.
    private func timebase() -> mach_timebase_info_data_t { var t = mach_timebase_info_data_t(); _ = mach_timebase_info(&t); return t }
    private func machMs(_ t: UInt64) -> Double { let b = timebase(); return Double(t) * Double(b.numer) / Double(b.denom) / 1_000_000.0 }
    private func outputHostTime() -> UInt64 {
        let b = timebase()
        let av = AVAudioSession.sharedInstance()
        let latence = max(0, min(0.25, av.outputLatency + av.ioBufferDuration))
        let ns = Double(mach_absolute_time()) * Double(b.numer) / Double(b.denom) + latence * 1_000_000_000
        return UInt64(max(0, ns * Double(b.denom) / Double(b.numer)))
    }

    @objc func linkEnable(_ call: CAPPluginCall) {
        let l = ensure()
        quantum = call.getDouble("quantum") ?? quantum
        ABLLinkSetActive(l, call.getBool("on") ?? true)
        call.resolve(["enabled": ABLLinkIsEnabled(l), "connected": ABLLinkIsConnected(l)])
    }

    @objc func linkState(_ call: CAPPluginCall) {
        guard let l = link else { call.resolve(["active": false]); return }
        // [LINK] la page envoie sa mesure (quantum) à chaque lecture : pas besoin d'un autre appel pour la changer
        if let q = call.getDouble("quantum"), q > 0 { quantum = q }
        let st = ABLLinkCaptureAppSessionState(l)
        // LECTURE SEULE : surtout PAS de ABLLinkCommitAppSessionState ici. La capture est un membre réutilisé de
        // LinkKit (aucune fuite), et la commettre 30 fois par seconde republie un état périmé dans la session :
        // avec un autre TAMBOUR qui fait la même chose, les deux se renvoyaient leur tempo/phase et la session
        // ne se stabilisait jamais (ça marchait avec Ableton Live, qui ne se laisse pas écraser).
        let t = outputHostTime()
        call.resolve([
            "active": true,
            "enabled": ABLLinkIsEnabled(l),
            "connected": ABLLinkIsConnected(l),
            "peers": ABLLinkNumPeers(l),
            "tempo": ABLLinkGetTempo(st),
            "beat": ABLLinkBeatAtTime(st, t, quantum),
            "phase": ABLLinkPhaseAtTime(st, t, quantum),
            "playing": ABLLinkIsPlaying(st),
            "startStop": ABLLinkIsStartStopSyncEnabled(l),
            "quantum": quantum,
            "hostMs": machMs(t)
        ])
    }

    @objc func linkSetTempo(_ call: CAPPluginCall) {
        let l = ensure()
        let st = ABLLinkCaptureAppSessionState(l)
        ABLLinkSetTempo(st, call.getDouble("bpm") ?? 120, outputHostTime())
        ABLLinkCommitAppSessionState(l, st)
        call.resolve()
    }

    @objc func linkSetPlaying(_ call: CAPPluginCall) {
        let l = ensure()
        let st = ABLLinkCaptureAppSessionState(l)
        ABLLinkSetIsPlaying(st, call.getBool("playing") ?? false, outputHostTime())
        ABLLinkCommitAppSessionState(l, st)
        call.resolve()
    }

    // [LINK] la page de TAMBOUR a exactement trois réglages : LINK (ON/OFF), SYNC START/STOP, APPAREILS CONNECTÉS.
    // LinkKit n'expose pas ces interrupteurs en C, mais sa vue de réglages porte les méthodes qui les actionnent
    // (enableLink:, enableStartStopSync:). On appelle CES méthodes sur SON instance : elle écrit ses propres
    // préférences et met la session en marche — un seul état, aucune seconde page ouverte par-dessus l'app.
    private func linkSettingsVC(_ l: ABLLinkRef) -> UIViewController? {
        guard let vc = ABLLinkSettingsViewController.instance(l) else { return nil }
        return vc as UIViewController
    }
    private func flipLinkSwitch(_ vc: UIViewController, _ nom: String, _ on: Bool) -> Bool {
        let sel = NSSelectorFromString(nom)
        guard vc.responds(to: sel) else { return false }
        let sw = UISwitch()
        sw.setOn(on, animated: false)
        _ = vc.perform(sel, with: sw)
        return true
    }

    @objc func linkSetEnabled(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let l = self.ensure()
            guard let vc = self.linkSettingsVC(l) else { call.reject("Réglages Link indisponibles"); return }
            guard self.flipLinkSwitch(vc, "enableLink:", call.getBool("on") ?? true) else { call.reject("Interrupteur Link indisponible"); return }
            call.resolve(["enabled": ABLLinkIsEnabled(l), "connected": ABLLinkIsConnected(l), "peers": ABLLinkNumPeers(l)])
        }
    }

    @objc func linkSetStartStop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let l = self.ensure()
            guard let vc = self.linkSettingsVC(l) else { call.reject("Réglages Link indisponibles"); return }
            guard self.flipLinkSwitch(vc, "enableStartStopSync:", call.getBool("on") ?? true) else { call.reject("Interrupteur Link indisponible"); return }
            call.resolve(["startStop": ABLLinkIsStartStopSyncEnabled(l)])
        }
    }

    @objc func midiNetwork(_ call: CAPPluginCall) {
        let s = MIDINetworkSession.default()
        if let on = call.getBool("on") { s.isEnabled = on }
        call.resolve(["enabled": s.isEnabled, "name": s.networkName, "connections": s.connections().count])
    }

    // ============ [RÉSEAU MIDI] sessions RTP-MIDI visibles et connexion explicite ============
    // midimittr fait exactement cela : une session CoreMIDI par appareil, et une connexion EXPLICITE
    // (MIDINetworkSession.addConnection) à celle que l'on veut piloter. Sans addConnection, l'iPad
    // voit seulement sa propre session et ne rejoint jamais celle du Pi : les messages partent alors
    // vers la dernière entrée ouverte (le SMC), d'où le mélange.
    private var netBrowser: NetServiceBrowser?
    private var netServices: [NetService] = []
    private var netVus: [[String: Any]] = []

    @objc func midiNetworkList(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if call.getBool("restart") == true || self.netBrowser == nil {
                self.netBrowser?.stop()
                self.netServices = []
                self.netVus = []
                let b = NetServiceBrowser()
                b.delegate = self
                b.searchForServices(ofType: "_apple-midi._udp.", inDomain: "local.")
                self.netBrowser = b
            }
            let s = MIDINetworkSession.default()
            call.resolve([
                "sessions": self.netVus,
                "enabled": s.isEnabled,
                "name": s.networkName,
                // [XCODE 26] une connexion MIDINetworkConnection n'a pas de nom, d'hôte ni de port : ils vivent
                // sur son MIDINetworkHost (host.name, host.address, host.port). Lire la connexion ne compile pas.
                "connections": s.connections().map { ["name": $0.host.name, "host": $0.host.address, "port": $0.host.port] }
            ])
        }
    }

    @objc func midiNetworkConnect(_ call: CAPPluginCall) {
        guard let host = call.getString("host"), let port = call.getInt("port") else {
            call.reject("host et port requis"); return
        }
        let nom = call.getString("name") ?? host
        DispatchQueue.main.async {
            let s = MIDINetworkSession.default()
            s.isEnabled = true
            // [XCODE 26] l'hôte se construit à partir du service Bonjour résolu (hostWithName:netService:),
            // sinon à partir de l'adresse et du port. addConnection: veut une MIDINetworkConnection, pas un hôte.
            let h: MIDINetworkHost
            if let svc = self.netServices.first(where: { $0.name == nom && $0.hostName != nil && $0.port > 0 }) {
                h = MIDINetworkHost(name: nom, netService: svc)
            } else {
                h = MIDINetworkHost(name: nom, address: host, port: port)
            }
            _ = s.addConnection(MIDINetworkConnection(host: h))
            call.resolve(["connections": s.connections().count, "name": nom])
        }
    }

    @objc func midiNetworkDisconnect(_ call: CAPPluginCall) {
        // [XCODE 26] le corps de la fermeture est extrait dans une méthode : la fermeture d'une seule ligne
        // évite l'ambiguïté async(execute:) / async(execute: DispatchWorkItem) qui faisait échouer la compilation.
        DispatchQueue.main.async { self.retirerConnexions(call) }
    }
    private func retirerConnexions(_ call: CAPPluginCall) {
        let s = MIDINetworkSession.default()
        let nom = call.getString("name"), hote = call.getString("host"), port = call.getInt("port")
        for c in s.connections() {
            // une connexion n'a ni name ni hostName : tout est sur son hôte (MIDINetworkHost)
            let parNom = nom.map { c.host.name == $0 } ?? false
            let parHote = hote.map { c.host.address == $0 || c.host.name == $0 } ?? false
            let parPort = port.map { c.host.port == $0 } ?? true
            if (parNom || parHote) && parPort { s.removeConnection(c) }
        }
        call.resolve(["connections": s.connections().count])
    }

    // ============ [MIXFADER] position du fader par le SDK Bluetooth LE (pas le MIDI) ============
    @objc func mixfaderStart(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.mfx?.stop()
            let b = TBMixfader()
            b.onFader = { [weak self] v in DispatchQueue.main.async { self?.notifyListeners("mixfader", data: ["value": Double(v)]) } }
            b.onState = { [weak self] s in DispatchQueue.main.async { self?.notifyListeners("mixfaderState", data: ["state": s]) } }
            self.mfx = b
            b.start()
            call.resolve()
        }
    }

    @objc func mixfaderStop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { self.mfx?.stop(); self.mfx = nil; call.resolve() }
    }

    // ============ [MANETTES] ESSAI : CE QUE GAMECONTROLLER VOIT DES MANETTES ============
    // Diagnostic seulement (RÉGLAGES › ESSAI MANETTES). La page lit l'état une vingtaine de fois par seconde : aucun
    // gestionnaire n'est posé sur les manettes, donc rien ne gêne ceux de WebKit (API Gamepad de la page).
    private func manInfo(_ c: GCController) -> [String: Any] {
        var d: [String: Any] = [:]
        d["nom"] = c.vendorName ?? "?"
        d["categorie"] = c.productCategory
        d["profil"] = c.extendedGamepad != nil ? "etendu" : (c.microGamepad != nil ? "micro" : "autre")
        d["elements"] = c.physicalInputProfile.allElements.count
        d["mouvement"] = c.motion != nil
        if let m = c.motion {
            d["gravite"] = m.hasGravityAndUserAcceleration
            d["rotation"] = m.hasRotationRate
            d["attitude"] = m.hasAttitude
            d["activationManuelle"] = m.sensorsRequireManualActivation
        }
        return d
    }

    @objc func manettes(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["liste": GCController.controllers().map { self.manInfo($0) }])
        }
    }

    // état du moment : boutons appuyés, axes hors du repos, mesures du mouvement (capteurs allumés si « mouvement » est vrai)
    @objc func manettesEtat(_ call: CAPPluginCall) {
        let avecMouvement = call.getBool("mouvement") ?? false
        DispatchQueue.main.async {
            var liste: [[String: Any]] = []
            for c in GCController.controllers() {
                var d = self.manInfo(c)
                let p = c.physicalInputProfile
                var appuyes: [String] = []
                for (nom, b) in p.buttons where b.isPressed { appuyes.append(nom) }
                d["appuyes"] = appuyes.sorted()
                var axes: [String: Any] = [:]
                for (nom, a) in p.axes where abs(a.value) > 0.05 { axes[nom] = Double(a.value) }
                d["axes"] = axes
                if let m = c.motion {
                    if avecMouvement && m.sensorsRequireManualActivation && !m.sensorsActive {
                        m.sensorsActive = true
                        self.manCapteurs.insert(ObjectIdentifier(c))
                    }
                    var mes: [String: Any] = [:]
                    if m.hasGravityAndUserAcceleration {
                        mes["gravite"] = [m.gravity.x, m.gravity.y, m.gravity.z]
                        mes["acceleration"] = [m.userAcceleration.x, m.userAcceleration.y, m.userAcceleration.z]
                    } else {
                        mes["acceleration"] = [m.acceleration.x, m.acceleration.y, m.acceleration.z]
                    }
                    if m.hasRotationRate { mes["rotation"] = [m.rotationRate.x, m.rotationRate.y, m.rotationRate.z] }
                    d["mesure"] = mes
                }
                liste.append(d)
            }
            call.resolve(["liste": liste])
        }
    }

    @objc func manettesArreter(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            for c in GCController.controllers() where self.manCapteurs.contains(ObjectIdentifier(c)) {
                c.motion?.sensorsActive = false
            }
            self.manCapteurs.removeAll()
            call.resolve()
        }
    }

    // ============ [VINYLE] TIMECODE LU EN NATIF ============
    // WebKit (getUserMedia) n'est pas fiable pour un timecode sur iOS : traitement de la voix, mono, micro de l'iPad gardé.
    // Ici l'entrée USB est ouverte directement (AVAudioEngine, mode « measurement » : sans traitement), en stéréo, décodée
    // dans le fil audio ; la page reçoit la vitesse 100 fois par seconde (événement « tc »), ou « tcerr » si l'entrée tombe.
    @objc func tcStart(_ call: CAPPluginCall) {
        tcDec.f0 = call.getDouble("f0") ?? tcDec.f0
        tcDec.dir = call.getDouble("dir") ?? tcDec.dir
        DispatchQueue.main.async {
            self.tcWanted = true
            do { call.resolve(try self.tcOpen()) } catch {
                self.tcWanted = false
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func tcStop(_ call: CAPPluginCall) {
        // [ROUTE] la fin du vinyle doit réévaluer la sortie (sinon elle restait sur la platine jusqu'au prochain événement)
        DispatchQueue.main.async {
            self.tcWanted = false
            self.sortieIpadForcee = false; self.sortieIpadEssai = false; self.sortieIpadRefusee = false
            self.tcClose(); self.scheduleRoute(); call.resolve()
        }
    }

    @objc func tcSet(_ call: CAPPluginCall) {
        if let f = call.getDouble("f0") { tcDec.f0 = f }
        if let d = call.getDouble("dir") { tcDec.dir = d }
        call.resolve()
    }

    private func tcClose() {
        tcTimer?.cancel(); tcTimer = nil
        tcUsbTimer?.cancel(); tcUsbTimer = nil
        if let e = tcEngine { e.stop() }
        tcEngine = nil
        tcEntreeEnCours = false; tcEntreePerdueDepuis = nil; tcDernierForcage = Date.distantPast
        applyBuffer()   // [DVS · TAMPON] le vinyle avait le sien (5/10/20 ms) : on rend le tampon demandé par la page pour le moteur web
    }

    private func tcOpen() throws -> [String: Any] {
        tcClose()
        // [DVS · ENTRÉE USB] tcOpen est SEUL à conduire la bascule vers l'USB : applyRoute et la veille ne doivent pas
        // toucher preferredInput pendant qu'il attend la route réelle (setPreferredInput(nil) → USB annulerait la bascule).
        tcEntreeEnCours = true
        defer { tcEntreeEnCours = false }
        // Un refus d'iOS (override speaker qui prend le micro intégré) reste acquis jusqu'à tcStop : sinon chaque
        // redémarrage du moteur relançait l'essai en boucle et la sortie ne se stabilisait jamais.
        sortieIpadForcee = false; sortieIpadEssai = false
        desarmMicro()   // [FREDONNE] le vinyle est prioritaire : on lâche le verrou du micro
        micExterne = false
        tcLastStart = Date()
        let av = AVAudioSession.sharedInstance()
        // [DVS · MICRO] L’autorisation « microphone » (Réglages → Confidentialité et sécurité → Microphone → TAMBOUR)
        // est exigée pour TOUTE entrée audio, USB comprise (cf. l’aide Serato sur le sujet) : sans elle, aucun timecode
        // n’arrive, et le voyant orange est normal. Jamais accordée : on la demande maintenant, l’utilisateur vient de
        // dire OUI. Refusée : message clair plutôt qu’une entrée silencieuse.
        let perm = etatPermissionMicro()
        if perm == "denied" {
            throw NSError(domain: "TAMBOUR", code: 6, userInfo: [NSLocalizedDescriptionKey: "MICROPHONE DÉSACTIVÉ POUR TAMBOUR : RÉGLAGES → CONFIDENTIALITÉ ET SÉCURITÉ → MICROPHONE → TAMBOUR (À ACTIVER). L’ACCÈS MICROPHONE COUVRE AUSSI L’ENTRÉE USB."])
        }
        if perm == "undetermined" {
            permissionMicroReponse = nil
            if #available(iOS 17.0, *) {
                AVAudioApplication.requestRecordPermission { [weak self] ok in
                    DispatchQueue.main.async { self?.permissionMicroReponse = ok }
                }
            } else {
                AVAudioSession.sharedInstance().requestRecordPermission { [weak self] ok in
                    DispatchQueue.main.async { self?.permissionMicroReponse = ok }
                }
            }
            let finPermission = Date().addingTimeInterval(30)
            while permissionMicroReponse == nil && Date() < finPermission { RunLoop.current.run(until: Date().addingTimeInterval(0.05)) }
            let accorde = permissionMicroReponse ?? false
            permissionMicroReponse = nil
            if !accorde {
                throw NSError(domain: "TAMBOUR", code: 6, userInfo: [NSLocalizedDescriptionKey: "MICROPHONE NON AUTORISÉ POUR TAMBOUR : RÉGLAGES → CONFIDENTIALITÉ ET SÉCURITÉ → MICROPHONE → TAMBOUR (À ACTIVER). L’ACCÈS MICROPHONE COUVRE AUSSI L’ENTRÉE USB."])
            }
        }
        // [DVS · ENTRÉE USB] Mode measurement TOUJOURS imposé, même si WebKit a déjà posé playAndRecord : en mode
        // .default, iPadOS garde le micro intégré comme entrée réelle malgré setPreferredInput(USB) quand aucun
        // casque n'est branché. Le contexte Web Audio est relancé par le guetteur statechange de djOpen.
        //
        // [DVS · SORTIE IPAD] On tente D’ABORD le son sur l’iPad : measurement + defaultToSpeaker. (Le micro restait
        // actif auparavant surtout à cause des réaffirmations qui annulaient setPreferredInput(USB).) Si iPadOS refuse
        // cette combinaison, on repasse SANS defaultToSpeaker : l’entrée USB marche alors, la sortie suit l’USB
        // (SORTIE SUR LA PLATINE : enceintes ou casque sur la platine).
        dvsSansHautParleur = false
        let optionsAvecHP: AVAudioSession.CategoryOptions = [.defaultToSpeaker, .allowBluetoothA2DP, .mixWithOthers]
        let optionsSansHP: AVAudioSession.CategoryOptions = [.allowBluetoothA2DP, .mixWithOthers]
        if av.category != .playAndRecord || av.mode != .measurement || !av.categoryOptions.contains(.defaultToSpeaker) {
            try av.setCategory(.playAndRecord, mode: .measurement, options: optionsAvecHP)
        }
        // [DVS · TAMPON] le tampon du vinyle vient du réglage 5 / 10 / 20 ms (défaut 10) : plus de 5 ms forcés pour toute la session.
        try? av.setPreferredSampleRate(48000)
        try? av.setPreferredIOBufferDuration(dvsBuffer)
        try av.setActive(true)
        RunLoop.current.run(until: Date().addingTimeInterval(0.05))   // laisse iOS appliquer catégorie + mode avant le choix de l'entrée
        guard let usb = av.availableInputs?.first(where: { $0.portType == .usbAudio }) else {
            throw NSError(domain: "TAMBOUR", code: 1, userInfo: [NSLocalizedDescriptionKey: "PLATINE USB NON TROUVÉE"])
        }
        try? av.overrideOutputAudioPort(.none)   // haut-parleur forcé = micro de l'iPad en entrée : on le lâche d'abord
        // [DVS · SORTIE LIBRE] aucun casque obligatoire : la sortie reste celle qu'iOS choisit (haut-parleur de
        // l'iPad, casque branché, ou sortie de la carte USB). On n'essaie pas de forcer le haut-parleur : sur iPad
        // cet override impose le micro intégré et le timecode cessait d'être lu sur l'entrée USB.
        // [DVS · ENTRÉE USB] setPreferredInput ne change pas la route instantanément, et AVAudioEngine fige son entrée
        // à sa création. On demande l'USB s'il n'est pas déjà la route réelle, puis on laisse iOS basculer SANS
        // re-toucher preferredInput (le reaffirmer remettait nil et annulait la bascule en cours), et on attend la
        // route RÉELLE avant de créer le moteur.
        func entreeUsbActive() -> Bool {
            av.currentRoute.inputs.contains { $0.portType == .usbAudio }
        }
        func attendreUsb(_ secondes: TimeInterval) {
            let fin = Date().addingTimeInterval(secondes)
            while !entreeUsbActive() && Date() < fin {
                RunLoop.current.run(until: Date().addingTimeInterval(0.02))
            }
        }
        if !entreeUsbActive() {
            try av.setPreferredInput(usb)
            attendreUsb(1.5)
        }
        if !entreeUsbActive() {
            // [DVS · SORTIE IPAD] defaultToSpeaker n’a pas laissé iPadOS prendre l’USB en entrée : on le retire.
            // L’entrée USB passe (c’est elle qui porte le timecode) ; la sortie suit le périphérique USB.
            dvsSansHautParleur = true
            try? av.setCategory(.playAndRecord, mode: .measurement, options: optionsSansHP)
            try? av.setActive(true)
            try? av.setPreferredInput(usb)
            attendreUsb(1.5)
        }
        if !entreeUsbActive() {
            // Deuxième tentative : relâcher puis redemander l'USB une seule fois, puis laisser basculer.
            try? av.setPreferredInput(nil)
            RunLoop.current.run(until: Date().addingTimeInterval(0.1))
            try? av.setPreferredInput(usb)
            attendreUsb(1.5)
        }
        if !entreeUsbActive() {
            // Dernier recours : reprendre la session en mode measurement (sans traitement de voix), puis redemander l'USB.
            dvsSansHautParleur = true
            try? av.setCategory(.playAndRecord, mode: .measurement, options: optionsSansHP)
            try? av.setActive(true)
            try? av.setPreferredInput(usb)
            attendreUsb(1.0)
        }
        guard entreeUsbActive() else {
            throw NSError(domain: "TAMBOUR", code: 4, userInfo: [NSLocalizedDescriptionKey: "ENTRÉE USB NON SÉLECTIONNÉE : LE MICRO DE L’IPAD EST RESTÉ ACTIF"])
        }
        // le nombre de canaux d'entrée se préfère une fois la route USB réellement en place
        try? av.setPreferredInputNumberOfChannels(min(2, av.maximumInputNumberOfChannels))
        let eng = AVAudioEngine()
        let input = eng.inputNode
        let fmt = input.outputFormat(forBus: 0)
        guard fmt.sampleRate > 0, fmt.channelCount > 0 else {
            throw NSError(domain: "TAMBOUR", code: 2, userInfo: [NSLocalizedDescriptionKey: "ENTRÉE USB SANS FORMAT"])
        }
        let dec = tcDec
        dec.sr = fmt.sampleRate
        dec.reset()
        // fil audio : rien d'autre que du calcul (pas d'allocation, pas de verrou)
        let sink = AVAudioSinkNode { _, frames, abl -> OSStatus in
            let list = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: abl))
            guard list.count > 0, let p0 = list[0].mData?.assumingMemoryBound(to: Float.self) else { return noErr }
            let n = Int(frames)
            if list.count > 1, let p1 = list[1].mData?.assumingMemoryBound(to: Float.self) {
                dec.process(UnsafePointer(p0), UnsafePointer(p1), n, 1)
            } else if list[0].mNumberChannels >= 2 {
                let st = Int(list[0].mNumberChannels)
                dec.process(UnsafePointer(p0), UnsafePointer(p0 + 1), n, st)
            } else {
                dec.process(UnsafePointer(p0), UnsafePointer(p0), n, 1)
            }
            return noErr
        }
        eng.attach(sink)
        eng.connect(input, to: sink, format: fmt)
        try eng.start()
        // [DVS · ENTRÉE USB] si le démarrage du moteur a fait retomber l'entrée sur le micro intégré, on refuse ce
        // moteur (sinon le timecode serait lu par le micro de l'iPad). Jamais de repli silencieux sur le micro.
        if !entreeUsbActive() {
            eng.stop()
            throw NSError(domain: "TAMBOUR", code: 5, userInfo: [NSLocalizedDescriptionKey: "LE MICRO DE L’IPAD A REPRIS L’ENTRÉE AU DÉMARRAGE"])
        }
        tcEngine = eng
        tcEntreePerdueDepuis = nil
        tcDernierForcage = Date.distantPast
        journaliserTampon("vinyle (démarrage)")
        scheduleRoute()   // [DVS · ENTRÉE USB] réévalue la route : réaffirme l'entrée USB (jamais override speaker pendant le timecode)
        // [DVS · MINUTERIE] file dédiée .userInteractive : la cadence de 10 ms ne dépend plus de la file principale.
        // SetEventHandler lit un instantané atomique (seqlock) : aucun verrou, le fil audio n'attend jamais la minuterie.
        // notifyListeners repasse par la file principale dans Capacitor (seule partie encore à mesurer).
        let t = DispatchSource.makeTimerSource(queue: tcQueue)
        t.schedule(deadline: .now() + .milliseconds(10), repeating: .milliseconds(10), leeway: .milliseconds(1))
        t.setEventHandler { [weak self] in
            guard let self = self, let s = dec.instantane() else { return }
            self.notifyListeners("tc", data: [
                "v": s.v, "q": s.q, "hz": s.hz, "lev": s.lev,
                "position": s.position,      // position cumulée du sillon (secondes, vitesse nominale)
                "hostTime": s.hostTime,      // mach_absolute_time() en ms, pour extrapoler entre deux messages
                "sr": s.sr, "epoch": s.epoch
            ])
        }
        t.resume()
        tcTimer = t
        // [DVS · ENTRÉE USB] veille permanente : si iOS remettait le micro intégré, on réaffirme l'entrée USB toutes les 250 ms
        // tant que ce moteur de timecode tourne. On ne force JAMAIS la sortie haut-parleur ici (c'est elle qui prenait le micro).
        tcUsbTimer?.cancel()
        let w = DispatchSource.makeTimerSource(queue: .main)
        w.schedule(deadline: .now() + .milliseconds(150), repeating: .milliseconds(250), leeway: .milliseconds(30))
        w.setEventHandler { [weak self] in
            guard let self = self, self.tcWanted, self.tcEngine === eng else { return }
            // [DVS · SORTIE LIBRE] le débranchement d'un casque ne coupe plus le timecode : le son suit simplement
            // la nouvelle route d'iOS (haut-parleur de l'iPad ou autre sortie). On ne surveille que l'entrée USB.
            if self.reaffirmerEntreeUSB() { self.tcEntreePerdueDepuis = nil; return }
            let maintenant = Date()
            if self.tcEntreePerdueDepuis == nil { self.tcEntreePerdueDepuis = maintenant }
            let depuis = self.tcEntreePerdueDepuis ?? maintenant
            // La route réelle n'est pas USB. On laisse d'abord iOS basculer, puis on ne relâche/redemande l'USB qu'UNE
            // fois toutes les 2,5 s : le faire toutes les 250 ms annulait chaque bascule en cours.
            if maintenant.timeIntervalSince(depuis) > 1.5, maintenant.timeIntervalSince(self.tcDernierForcage) > 2.5 {
                self.tcDernierForcage = maintenant
                _ = self.reaffirmerEntreeUSB(forcer: true)
            }
            if maintenant.timeIntervalSince(depuis) > 6 {
                // Au bout de 6 s sans USB on s'arrête, plutôt que de continuer à lire le micro intégré en silence.
                self.tcWanted = false
                self.tcClose()
                self.notifyListeners("tcerr", data: ["err": "L’ENTRÉE USB A ÉTÉ PERDUE : LE MICRO DE L’IPAD A REPRIS L’ENTRÉE"])
                self.scheduleRoute()
            }
        }
        w.resume()
        tcUsbTimer = w
        return [
            "input": av.currentRoute.inputs.first?.portName ?? usb.portName, "channels": Int(fmt.channelCount), "sr": fmt.sampleRate,
            "entreeUsb": av.currentRoute.inputs.contains { $0.portType == .usbAudio },
            "tamponMs": av.ioBufferDuration * 1000, "frequence": av.sampleRate,
            "demandeMs": dvsBuffer * 1000
        ]
    }

    // la page change la session (WebKit), la platine est débranchée ou rebranchée : le moteur s'arrête ; on le relance
    @objc private func tcConfigChanged(_ n: Notification) {
        guard let e = n.object as? AVAudioEngine, e === tcEngine else { return }
        // relance reportée (au moins 0,6 s après le démarrage précédent) plutôt qu'abandonnée : pas de boucle, pas de coupure définitive
        let wait = max(0.25, 0.6 - Date().timeIntervalSince(tcLastStart))
        DispatchQueue.main.asyncAfter(deadline: .now() + wait) {
            guard self.tcWanted, self.tcEngine === e else { return }
            do { _ = try self.tcOpen() } catch {
                self.tcWanted = false
                self.tcClose()
                self.notifyListeners("tcerr", data: ["err": error.localizedDescription])
            }
        }
    }
}

// décodeur du timecode, même méthode que le worklet tb-deck (www/moteur/synthe-worklet.js) :
// stéréo en quadrature (avant, arrière) ; sinon mono, vitesse par la période de la porteuse.
// [DVS · POSITION] il cumule aussi la phase du sillon (position en secondes à vitesse nominale) et l'horodate
// (mach_absolute_time en ms). La minuterie lit un instantané atomique sans verrou (seqlock) : plus de données en course.
struct TCInstantane {
    var position: Double = 0, v: Double = 0, hz: Double = 0, lev: Double = 0
    var sr: Double = 48000, hostTime: Double = 0
    var q: Int = 0, epoch: Int = 0
}

final class TCDecoder {
    var sr: Double = 48000, f0: Double = 1000, dir: Double = 1
    var v: Double = 0, hz: Double = 0, lev: Double = 0, q: Int = 0
    private var ph = 0.0, hl = 0.0, hr = 0.0, el = 1e-6, er = 1e-6, xc = 0.0, qs = 0.5, ref = 1e-6, tc = 0.0, fh = 0.0
    private var ix = 0.0, zs = 0.0, zt = 0.0, zp = 0.0, arm = false, mv = 0.0, hold = 2048
    // [DVS · POSITION] phase cumulée (échantillons à sr) et époque (incrémentée à chaque reset = moteur relancé)
    private var pos = 0.0
    private var epoch = 0

    // ---- instantané publié par le fil audio, lu par la minuterie : seqlock, échange atomique SANS VERROU ----
    private let seq: UnsafeMutablePointer<UInt64> = {
        let p = UnsafeMutablePointer<UInt64>.allocate(capacity: 1)
        p.initialize(to: 0)
        return p
    }()
    private var pPosition = 0.0, pV = 0.0, pHz = 0.0, pLev = 0.0, pSr = 48000.0, pHost = 0.0
    private var pQ = 0, pEpoch = 0
    private var tb = mach_timebase_info_data_t()

    deinit { seq.deallocate() }

    // écriture (fil audio) : compteur impair → champs → compteur pair. Aucun verrou, aucune attente, aucune allocation.
    private func publier() {
        let s = tb_atomic_load_u64(seq)
        tb_atomic_store_u64(seq, s &+ 1)
        pPosition = pos / sr; pV = tc; pHz = fh; pLev = el + er; pQ = q; pSr = sr; pEpoch = epoch
        if tb.denom == 0 { _ = mach_timebase_info(&tb) }
        if tb.denom != 0 { pHost = Double(mach_absolute_time()) * Double(tb.numer) / Double(tb.denom) / 1_000_000.0 }
        tb_atomic_store_u64(seq, s &+ 2)
    }

    // lecture (minuterie) : réessaie tant que le compteur a bougé ; nil si une écriture dure anormalement longtemps.
    func instantane() -> TCInstantane? {
        for _ in 0..<8 {
            let a = tb_atomic_load_u64(seq)
            if (a & 1) == 1 { continue }
            var r = TCInstantane()
            r.position = pPosition; r.v = pV; r.hz = pHz; r.lev = pLev; r.sr = pSr; r.hostTime = pHost; r.q = pQ; r.epoch = pEpoch
            if tb_atomic_load_u64(seq) == a { return r }
        }
        return nil
    }

    func reset() {
        ph = 0; hl = 0; hr = 0; el = 1e-6; er = 1e-6; xc = 0; qs = 0.5; ref = 1e-6; tc = 0; fh = 0
        ix = 0; zs = 0; zt = 0; zp = 0; arm = false; mv = 0; hold = Int(sr * 0.04)
        v = 0; hz = 0; lev = 0; q = 0
        pos = 0; epoch += 1
        publier()   // la minuterie voit tout de suite la remise à zéro (époque suivante)
    }

    func process(_ pl: UnsafePointer<Float>, _ pr: UnsafePointer<Float>, _ n: Int, _ st: Int) {
        let SR = sr, f0 = self.f0
        let kt = 1 - exp(-1 / (SR * 0.003)), kh = 1 - exp(-2 * Double.pi * 40 / SR)
        let ke = 1 - exp(-1 / (SR * 0.01)), kr = 1 - exp(-1 / (SR * 4)), w = 2 * Double.pi * f0 / SR
        var qq = 0
        var pp = pos
        for j in 0..<n {
            var l = Double(pl[j * st]), r = Double(pr[j * st])
            hl += kh * (l - hl); hr += kh * (r - hr); l -= hl; r -= hr
            el += ke * (l * l - el); er += ke * (r * r - er); xc += ke * (l * r - xc)
            let e = el + er
            ref = max(e, ref + (e - ref) * kr)
            let p = atan2(l / (el + 1e-12).squareRoot(), r / (er + 1e-12).squareRoot())
            var d = p - ph
            if d > Double.pi { d -= 2 * Double.pi } else if d < -Double.pi { d += 2 * Double.pi }
            ph = p
            let cr = abs(xc) / (el * er + 1e-24).squareRoot(), bl = min(el, er) / (max(el, er) + 1e-24)
            qs += ke * ((cr < 0.5 && bl > 0.1 ? 1 : 0) - qs)
            let stereo = qs > 0.5
            let x = el >= er ? l : r, a = 0.25 * max(el, er).squareRoot()
            ix += 1
            if x < -a { arm = true }
            if arm && zs <= 0 && x > 0 {
                let t = ix - 1 + zs / (zs - x), per = t - zt
                zt = t; arm = false
                if per > 1.5 {
                    let ok = zp > 0 && abs(per - zp) < 0.2 * zp, f = SR / per
                    zp = per
                    if ok { mv = (f < 3 * f0 && f > 0.05 * f0) ? f / f0 : 0 }
                }
            }
            if ix - zt > SR / (0.05 * f0) { mv = 0; zp = 0 }
            zs = x
            if hold > 0 { hold -= 1 }
            let on = hold == 0 && e > ref * 3e-4 && e > 2e-6
            let vv = stereo ? d / w * dir : mv, ff = stereo ? d * SR / (2 * Double.pi) : mv * f0
            tc += kt * ((on ? vv : 0) - tc)
            fh += ke * ((on ? ff : 0) - fh)
            qq = on ? (stereo ? 2 : (mv != 0 ? 1 : 0)) : 0
            // [DVS · POSITION] cumul de la phase : chaque échantillon décode fait avancer le sillon de vv échantillon
            // (un tour en arrière diminue la position, une main posée ne la change pas).
            if on { pp += vv }
        }
        pos = pp
        v = tc; hz = fh; lev = el + er; q = qq
        publier()
    }
}

// ============ [RÉSEAU MIDI] découverte Bonjour des sessions RTP-MIDI ============
// Une session par appareil : le Pi annonce TAMBOUR-PI, chaque iPad annonce la sienne.
// La page les liste (RÉGLAGES › SYNCHRO › SESSIONS RÉSEAU) et se connecte à celle que l'on choisit.
extension TambourNatifPlugin: NetServiceBrowserDelegate, NetServiceDelegate {
    public func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
        service.delegate = self
        netServices.append(service)
        service.resolve(withTimeout: 3)
    }

    public func netServiceDidResolveAddress(_ sender: NetService) {
        let hote = sender.hostName ?? ""
        let port = sender.port
        if hote.isEmpty || port <= 0 { return }
        let deja = netVus.contains { ($0["name"] as? String) == sender.name }
        if deja { return }
        netVus.append(["name": sender.name, "host": hote, "port": port])
        notifyListeners("midiNetwork", data: ["sessions": netVus])
    }

    public func netService(_ sender: NetService, didNotResolve errorDict: [String: NSNumber]) {}

    public func netServiceBrowser(_ browser: NetServiceBrowser, didRemove service: NetService, moreComing: Bool) {
        netVus.removeAll { ($0["name"] as? String) == service.name }
        netServices.removeAll { $0 === service }
        notifyListeners("midiNetwork", data: ["sessions": netVus])
    }
}

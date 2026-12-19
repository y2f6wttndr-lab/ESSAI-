// TAMBOUR MIXER — réglages audio natifs (Capacitor 8, iOS 15+).
//
// La page demande une taille de tampon (en échantillons) et une fréquence ; le module
// pose les préférences AVAudioSession, réactive la session pour que WebKit les prenne,
// puis rend les valeurs RÉELLES. C'est ce qui permet d'entendre ce qui détériore le
// son : 32–64 échantillons ou 22 050 Hz coûtent beaucoup plus de calcul par seconde.
//
// Licence : GPL-3.0.
import Foundation
import AVFoundation
import Capacitor

@objc(AudioReglagesPlugin)
public class AudioReglagesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AudioReglagesPlugin"
    public let jsName = "AudioReglages"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "reglages", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "etat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "route", returnType: CAPPluginReturnPromise)
    ]

    private var tamponSecondes: Double = 0
    private var frequenceVoulue: Double = 0
    private var configure = false

    override public func load() {
        NotificationCenter.default.addObserver(
            self, selector: #selector(reconfigurer(_:)),
            name: AVAudioSession.routeChangeNotification, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(reconfigurer(_:)),
            name: AVAudioSession.interruptionNotification, object: nil)
        NotificationCenter.default.addObserver(
            self, selector: #selector(reconfigurer(_:)),
            name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
    }

    @objc func reglages(_ call: CAPPluginCall) {
        let tampon = call.getInt("tampon") ?? 128
        let frequence = call.getDouble("frequence") ?? 0
        let force = call.getBool("force") ?? false
        let av = AVAudioSession.sharedInstance()
        let base = frequence > 0 ? frequence : av.sampleRate
        let ms = base > 0 ? (Double(tampon) / base) * 1000 : 0

        DispatchQueue.main.async {
            self.frequenceVoulue = frequence
            self.tamponSecondes = max(0, min(0.1, ms / 1000))
            self.appliquer(force: force)
            DispatchQueue.main.asyncAfter(deadline: .now() + (force ? 0.8 : 0.35)) {
                let a = AVAudioSession.sharedInstance()
                call.resolve([
                    "tampon": tampon,
                    "tamponMs": a.ioBufferDuration * 1000,
                    "frequence": a.sampleRate,
                    "demandeMs": ms,
                    "categorie": a.category.rawValue
                ])
            }
        }
    }

    private func appliquer(force: Bool) {
        let av = AVAudioSession.sharedInstance()
        if !configure {
            configure = true
            do {
                try av.setCategory(.playback, mode: .default, options: [])
            } catch {
                // on continue : les préférences restent utiles même si la catégorie échoue
            }
        }
        if frequenceVoulue > 0 { try? av.setPreferredSampleRate(frequenceVoulue) }
        if tamponSecondes > 0 { try? av.setPreferredIOBufferDuration(tamponSecondes) }

        if force {
            // iOS n'applique la préférence qu'à une (ré)activation de la session.
            try? av.setActive(false)
            if frequenceVoulue > 0 { try? av.setPreferredSampleRate(frequenceVoulue) }
            if tamponSecondes > 0 { try? av.setPreferredIOBufferDuration(tamponSecondes) }
            try? av.setActive(true)
        } else if av.isOtherAudioPlaying {
            try? av.setActive(true)
        }
    }

    @objc private func reconfigurer(_ n: Notification) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            self.appliquer(force: false)
        }
    }

    @objc func etat(_ call: CAPPluginCall) {
        let av = AVAudioSession.sharedInstance()
        call.resolve([
            "tamponMs": av.ioBufferDuration * 1000,
            "tamponEchantillons": av.ioBufferDuration * av.sampleRate,
            "frequence": av.sampleRate,
            "frequenceVoulue": frequenceVoulue,
            "categorie": av.category.rawValue,
            "route": av.currentRoute.outputs.map { $0.portType.rawValue }.joined(separator: ","),
            "latence": av.outputLatency * 1000
        ])
    }

    @objc func route(_ call: CAPPluginCall) {
        let av = AVAudioSession.sharedInstance()
        call.resolve([
            "sorties": av.currentRoute.outputs.map { ["nom": $0.portName, "type": $0.portType.rawValue] },
            "entrees": av.currentRoute.inputs.map { ["nom": $0.portName, "type": $0.portType.rawValue] }
        ])
    }
}

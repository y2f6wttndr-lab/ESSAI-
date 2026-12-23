// TAMBOUR · PontMini — décodeur de timecode USB pour iOS 9.
// Même principe que le décodeur natif de TAMBOUR (plugins/tambour-natif, TCDecoder) :
//   · stéréo en quadrature (canaux gauche/droite en quadrature) ou mono à passages par zéro ;
//   · la phase de la porteuse (f0 = 1000 ou 2000 Hz) donne la vitesse signée, la fréquence donne le sens ;
//   · on cumule les échantillons décodés pour obtenir la POSITION du sillon, pas seulement la vitesse.
// Différences avec le décodeur de l'app iOS 15 : pas de seqlock, pas de pile de publication ; process() est appelé
// depuis le bloc de tap audio et le révèle directement. Aucune allocation dans process().
// Licence : GPL-3.0 (voir CREDITS.md).
import Foundation

final class TimecodeDecoder {
    var sr: Double = 48000
    var f0: Double = 1000
    var dir: Double = 1

    // Lues par l'interface (timer sur le thread principal) : valeurs simples, pas de verrou.
    private(set) var v: Double = 0       // vitesse lissée (1 = 33 tours à pitch 0)
    private(set) var hz: Double = 0      // fréquence de porteuse mesurée
    private(set) var lev: Double = 0     // niveau (canaux gauche + droit)
    private(set) var q: Int = 0          // 0 aucun timecode · 1 mono (vitesse) · 2 stéréo (avance/arrière)
    private(set) var position: Double = 0   // position cumulée du sillon, en secondes
    private(set) var epoch: Int = 0      // incrémentée à chaque reset() : nouvelle capture

    private var ph = 0.0, hl = 0.0, hr = 0.0, el = 1e-6, er = 1e-6, xc = 0.0, qs = 0.5, ref = 1e-6, tc = 0.0, fh = 0.0
    private var ix = 0.0, zs = 0.0, zt = 0.0, zp = 0.0, arm = false, mv = 0.0, hold = 2048
    private var pos = 0.0

    func reset() {
        ph = 0; hl = 0; hr = 0; el = 1e-6; er = 1e-6; xc = 0; qs = 0.5; ref = 1e-6; tc = 0; fh = 0
        ix = 0; zs = 0; zt = 0; zp = 0; arm = false; mv = 0; hold = Int(sr * 0.04)
        v = 0; hz = 0; lev = 0; q = 0
        pos = 0; position = 0; epoch += 1
    }

    // pl / pr : canaux gauche et droit non entrelacés (format du tap AVAudioEngine), n = nombre d'échantillons.
    func process(_ pl: UnsafePointer<Float>, _ pr: UnsafePointer<Float>, _ n: Int) {
        let SR = sr, f0 = self.f0
        let kt = 1 - exp(-1 / (SR * 0.003)), kh = 1 - exp(-2 * Double.pi * 40 / SR)
        let ke = 1 - exp(-1 / (SR * 0.01)), kr = 1 - exp(-1 / (SR * 4)), w = 2 * Double.pi * f0 / SR
        var qq = 0
        var pp = pos
        for j in 0..<n {
            var l = Double(pl[j]), r = Double(pr[j])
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
            if on { pp += vv }
        }
        pos = pp
        v = tc; hz = fh; lev = el + er; q = qq
        position = pos / SR
    }
}

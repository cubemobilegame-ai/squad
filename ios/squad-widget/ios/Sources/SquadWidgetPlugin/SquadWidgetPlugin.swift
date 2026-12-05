import Foundation
import UIKit
import Capacitor
#if canImport(WidgetKit)
import WidgetKit
#endif
#if canImport(ActivityKit)
import ActivityKit
#endif
import CryptoKit

#if canImport(ActivityKit)
/// Definicja identyczna jak w rozszerzeniu widżetu (SquadLive.swift).
@available(iOS 16.1, *)
struct SquadLiveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var title: String
        var place: String
        var cat: String
        var start: Date
        var from: Date
        var faces: [String]
        var people: String
        var more: Int
        var pre: String
        var open: String
        var live: String
        var seg: [Double]
        var hi: Int
        var ini: String
        var none: Bool
        var msg1: String
        var msg2: String
        var cta: String
        var short: String
        var nxl: String? = nil
        var nxt: String? = nil
        var nxs: Date? = nil
        var lite: Int? = nil     // poziom uproszczenia wyglądu (0 = pełny), gdy iOS odrzuca pełny wygląd
    }
    var id: String
}

/// Definicja identyczna jak w rozszerzeniu widżetu (SquadLive.swift).
@available(iOS 16.1, *)
struct SquadWeekAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var days: [Int]
        var lb: [String]
        var hd: String
        var pill: String
        var n: Int
        var nt: String
        var ni: String
        var hasNext: Bool
        var start: Date
        var pre: String
        var open: String
        var nid: String
    }
    var id: String
}
#endif

/// Zapisuje najbliższe dropy do App Group, skąd czyta je widżet, i odświeża widżet.
@objc(SquadWidgetPlugin)
public class SquadWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SquadWidgetPlugin"
    public let jsName = "SquadWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "live", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "week", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveLog", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "liveToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "banner", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "bg", returnType: CAPPluginReturnPromise)
    ]
    private let group = "group.com.cubemobilegames.squad"

    /// Dziennik stanów Live Activity (diagnostyka): zapisywany w App Group, odczyt przez liveLog.
    private func logLive(_ m: String) {
        guard let d = UserDefaults(suiteName: group) else { return }
        let f = DateFormatter(); f.dateFormat = "HH:mm:ss"
        var l = d.stringArray(forKey: "liveLog") ?? []
        l.append(f.string(from: Date()) + " " + m)
        d.set(Array(l.suffix(12)), forKey: "liveLog")
    }
    /// Token „push-to-start”: pozwala serwerowi uruchomić wyspę, gdy aplikacja jest zamknięta (iOS 17.2+).
    public override func load() {
        #if canImport(ActivityKit)
        if #available(iOS 17.2, *) {
            Task {
                for await d in Activity<SquadLiveAttributes>.pushToStartTokenUpdates {
                    UserDefaults(suiteName: "group.com.cubemobilegames.squad")?.set(d.map { String(format: "%02x", $0) }.joined(), forKey: "liveStartTok")
                }
            }
        }
        #endif
    }

    private var bannerWin: UIWindow?
    private var bannerAct: BannerAct?
    private var bannerKill: (() -> Void)?

    /// Belka „Udostępnij drop ekipie”: rozwija się z wyspy, leży NAD paskiem stanu (osobne okno), wraca do wyspy.
    @objc func banner(_ call: CAPPluginCall) {
        let text = call.getString("text") ?? ""
        let hold = call.getDouble("hold") ?? 4.2
        DispatchQueue.main.async {
            self.bannerKill?()
            let scenes = UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene })
            guard let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first(where: { $0.activationState == .foregroundInactive }) ?? scenes.first else {
                call.reject("brak sceny")
                return
            }
            let sb = scene.windows.first?.safeAreaInsets.top ?? 0
            let sw = scene.screen.bounds.width
            let island = sb >= 54
            let w1 = min(sw - 24, 420)
            let h1: CGFloat = 70
            let w0: CGFloat = island ? 126 : 100
            let h0: CGFloat = island ? 37 : 28
            let topEnd: CGFloat = island ? 56 : sb + 6
            let topStart: CGFloat = island ? 11 : sb + 6
            let startRect = CGRect(x: (sw - w0) / 2, y: topStart, width: w0, height: h0)
            let endRect = CGRect(x: (sw - w1) / 2, y: topEnd, width: w1, height: h1)

            let win = BannerWindow(windowScene: scene)
            win.windowLevel = UIWindow.Level.statusBar + 1
            win.backgroundColor = .clear
            let rvc = UIViewController()
            rvc.view.backgroundColor = .clear
            win.rootViewController = rvc
            win.isHidden = false

            let pill = UIView(frame: startRect)
            pill.backgroundColor = .black
            pill.clipsToBounds = true
            pill.layer.cornerRadius = h0 / 2
            pill.layer.cornerCurve = .continuous
            pill.layer.borderWidth = 1
            pill.layer.borderColor = UIColor(white: 1, alpha: 0.13).cgColor
            rvc.view.addSubview(pill)

            let cv = UIView(frame: CGRect(x: (w0 - w1) / 2, y: 0, width: w1, height: h1))
            cv.autoresizingMask = [.flexibleLeftMargin, .flexibleRightMargin]
            cv.alpha = 0
            pill.addSubview(cv)
            let cy = h1 / 2

            let ring = UIView(frame: CGRect(x: 30, y: cy - 20, width: 40, height: 40))
            cv.addSubview(ring)
            let green = UIColor(red: 0.204, green: 0.824, blue: 0.482, alpha: 1)
            let circ = CAShapeLayer()
            circ.path = UIBezierPath(arcCenter: CGPoint(x: 20, y: 20), radius: 16.7, startAngle: -CGFloat.pi / 2, endAngle: CGFloat.pi * 1.5, clockwise: true).cgPath
            circ.fillColor = UIColor.clear.cgColor
            circ.strokeColor = green.cgColor
            circ.lineWidth = 3.5
            circ.lineCap = .round
            circ.strokeEnd = 0
            ring.layer.addSublayer(circ)
            let chk = CAShapeLayer()
            let cp = UIBezierPath()
            cp.move(to: CGPoint(x: 12.5, y: 20.8))
            cp.addLine(to: CGPoint(x: 17.5, y: 25.8))
            cp.addLine(to: CGPoint(x: 27.5, y: 15))
            chk.path = cp.cgPath
            chk.fillColor = UIColor.clear.cgColor
            chk.strokeColor = green.cgColor
            chk.lineWidth = 3.5
            chk.lineCap = .round
            chk.lineJoin = .round
            chk.strokeEnd = 0
            ring.layer.addSublayer(chk)

            let btnSize: CGFloat = 42
            let btn = UIView(frame: CGRect(x: w1 - 30 - btnSize, y: cy - btnSize / 2, width: btnSize, height: btnSize))
            btn.backgroundColor = .white
            btn.layer.cornerRadius = btnSize / 2
            let cfg = UIImage.SymbolConfiguration(pointSize: 17, weight: .bold)
            let iv = UIImageView(image: UIImage(systemName: "square.and.arrow.up", withConfiguration: cfg))
            iv.tintColor = .black
            iv.contentMode = .center
            iv.frame = btn.bounds
            btn.addSubview(iv)
            cv.addSubview(btn)

            let lx: CGFloat = 30 + 40 + 16
            let lab = UILabel(frame: CGRect(x: lx, y: cy - 12, width: btn.frame.minX - 14 - lx, height: 24))
            lab.text = text
            lab.textColor = .white
            lab.font = UIFont.systemFont(ofSize: 15.5, weight: .medium)
            lab.adjustsFontSizeToFitWidth = true
            lab.minimumScaleFactor = 0.8
            cv.addSubview(lab)

            var dismissed = false
            let finish: () -> Void = { [weak self] in
                win.isHidden = true
                if self?.bannerWin === win { self?.bannerWin = nil; self?.bannerKill = nil }
            }
            let dismiss: () -> Void = {
                if dismissed { return }
                dismissed = true
                UIView.animate(withDuration: 0.2, delay: 0, options: [.curveEaseIn]) { cv.alpha = 0 }
                let ca = CABasicAnimation(keyPath: "cornerRadius")
                ca.fromValue = h1 / 2
                ca.toValue = h0 / 2
                ca.duration = 0.45
                ca.beginTime = CACurrentMediaTime() + 0.16
                ca.fillMode = .backwards
                ca.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
                pill.layer.cornerRadius = h0 / 2
                pill.layer.add(ca, forKey: "cr")
                UIView.animate(withDuration: 0.45, delay: 0.16, options: [.curveEaseInOut], animations: { pill.frame = startRect }, completion: { _ in finish() })
            }
            self.bannerWin = win
            self.bannerKill = { dismissed = true; finish() }

            let act = BannerAct()
            act.onTap = { [weak self] in
                dismiss()
                self?.notifyListeners("bannerTap", data: [:])
            }
            act.onSwipe = { dismiss() }
            self.bannerAct = act
            let tap = UITapGestureRecognizer(target: act, action: #selector(BannerAct.tap))
            pill.addGestureRecognizer(tap)
            let sw2 = UISwipeGestureRecognizer(target: act, action: #selector(BannerAct.swipe))
            sw2.direction = .up
            pill.addGestureRecognizer(sw2)

            let gen = UIImpactFeedbackGenerator(style: .soft)
            gen.prepare()
            gen.impactOccurred()

            UIView.animate(withDuration: 0.6, delay: 0, usingSpringWithDamping: 0.62, initialSpringVelocity: 0, options: [], animations: { pill.frame = endRect }, completion: nil)
            let cr = CABasicAnimation(keyPath: "cornerRadius")
            cr.fromValue = h0 / 2
            cr.toValue = h1 / 2
            cr.duration = 0.45
            cr.timingFunction = CAMediaTimingFunction(name: .easeOut)
            pill.layer.cornerRadius = h1 / 2
            pill.layer.add(cr, forKey: "cr")
            UIView.animate(withDuration: 0.34, delay: 0.16, options: [.curveEaseOut]) { cv.alpha = 1 }

            let a1 = CABasicAnimation(keyPath: "strokeEnd")
            a1.fromValue = 0
            a1.toValue = 1
            a1.duration = 0.5
            a1.beginTime = CACurrentMediaTime() + 0.5
            a1.fillMode = .backwards
            a1.timingFunction = CAMediaTimingFunction(name: .easeOut)
            circ.strokeEnd = 1
            circ.add(a1, forKey: "s")
            let a2 = CABasicAnimation(keyPath: "strokeEnd")
            a2.fromValue = 0
            a2.toValue = 1
            a2.duration = 0.35
            a2.beginTime = CACurrentMediaTime() + 0.9
            a2.fillMode = .backwards
            a2.timingFunction = CAMediaTimingFunction(name: .easeOut)
            chk.strokeEnd = 1
            chk.add(a2, forKey: "s")
            let pop = CAKeyframeAnimation(keyPath: "transform.scale")
            pop.values = [1.0, 1.18, 1.0]
            pop.duration = 0.4
            pop.beginTime = CACurrentMediaTime() + 1.2
            ring.layer.add(pop, forKey: "pop")

            DispatchQueue.main.asyncAfter(deadline: .now() + hold) { dismiss() }
            call.resolve()
        }
    }

    /// Kolor natywnego tła okna/webview (widać go w zaokrąglonych rogach nad klawiaturą): jasny w białym czacie, ciemny poza nim.
    @objc func bg(_ call: CAPPluginCall) {
        let light = call.getBool("light") ?? false
        let c = light ? UIColor.white : UIColor(red: 11.0/255, green: 11.0/255, blue: 18.0/255, alpha: 1)
        DispatchQueue.main.async {
            self.bridge?.viewController?.view.backgroundColor = c
            self.bridge?.viewController?.view.window?.backgroundColor = c
            self.bridge?.webView?.backgroundColor = c
            self.bridge?.webView?.scrollView.backgroundColor = c
            if #available(iOS 15.0, *) { self.bridge?.webView?.underPageBackgroundColor = c }
        }
        call.resolve()
    }

    /// Delikatna natywna wibracja (iOS nie pozwala na nią z przeglądarki bez dotyku).
    @objc func haptic(_ call: CAPPluginCall) {
        let k = call.getString("k") ?? "soft"
        DispatchQueue.main.async {
            if k == "success" {
                let g = UINotificationFeedbackGenerator()
                g.prepare()
                g.notificationOccurred(.success)
            } else {
                let g = UIImpactFeedbackGenerator(style: k == "light" ? .light : .soft)
                g.prepare()
                g.impactOccurred()
            }
        }
        call.resolve()
    }

    @objc func liveToken(_ call: CAPPluginCall) {
        var v = UserDefaults(suiteName: group)?.string(forKey: "liveStartTok") ?? ""
        #if canImport(ActivityKit)
        if #available(iOS 17.2, *), let d = Activity<SquadLiveAttributes>.pushToStartToken {
            v = d.map { String(format: "%02x", $0) }.joined()
        }
        #endif
        call.resolve(["v": v])
    }

    private var watched = Set<String>()
    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private func watch(_ a: Activity<SquadLiveAttributes>) {
        if watched.contains(a.id) { return }
        watched.insert(a.id)
        logLive("start " + a.attributes.id + " " + String(describing: a.activityState))
        Task { [weak self] in
            for await st in a.activityStateUpdates { self?.logLive("stan " + String(describing: st)) }
        }
    }
    #endif

    @objc func liveLog(_ call: CAPPluginCall) {
        var l: [String] = []
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
            let cur = Activity<SquadLiveAttributes>.activities
            l.append("teraz: " + cur.map { String($0.attributes.id.prefix(6)) + "=" + String(describing: $0.activityState) }.joined(separator: ","))
            l.append("wlaczone=" + String(ActivityAuthorizationInfo().areActivitiesEnabled))
        }
        #endif
        if let d = UserDefaults(suiteName: group) { l += d.stringArray(forKey: "liveLog") ?? []; d.removeObject(forKey: "liveLog") }
        call.resolve(["log": l.joined(separator: " | ")])
    }

    @objc func update(_ call: CAPPluginCall) {
        let json = call.getString("json") ?? "[]"
        if let d = UserDefaults(suiteName: group) {
            d.set(json.data(using: .utf8), forKey: "drops")
        }
        #if canImport(WidgetKit)
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
        #endif
        call.resolve()
    }

    /// Czy widżet poprosił o „Nowy drop” (znacznik zapisany przez przycisk „+” w małym widżecie).
    @objc func pending(_ call: CAPPluginCall) {
        var v = false
        if let d = UserDefaults(suiteName: group), d.bool(forKey: "pendingNew") {
            v = true
            d.set(false, forKey: "pendingNew")
        }
        call.resolve(["v": v])
    }

    /// Zapisuje twarz (data:URL albo adres) w App Group i zwraca nazwę pliku.
    private func saveFace(_ src: String) async -> String? {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else { return nil }
        let dir = root.appendingPathComponent("la")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let h = SHA256.hash(data: Data(src.utf8)).prefix(10).map { String(format: "%02x", $0) }.joined()
        let f = dir.appendingPathComponent(h + ".png")
        if FileManager.default.fileExists(atPath: f.path) { return h + ".png" }
        var data: Data?
        if src.hasPrefix("data:"), let c = src.firstIndex(of: ",") {
            data = Data(base64Encoded: String(src[src.index(after: c)...]))
        } else if let u = URL(string: src) {
            data = try? await URLSession.shared.data(from: u).0
        }
        guard let d = data, let img = UIImage(data: d), let png = img.pngData() else { return nil }
        try? png.write(to: f)
        return h + ".png"
    }

    /// Uruchamia / aktualizuje / kończy Live Activity („Drop na wyspie”). json = obiekt albo "" (zakończ).
    @objc func live(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        let json = call.getString("json") ?? ""
        Task {
            if let err = await self.liveRun(json) { call.resolve(["err": err]) } else { call.resolve() }
        }
        #else
        call.resolve()
        #endif
    }

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private func liveRun(_ json: String) async -> String? {
        let cur = Activity<SquadLiveAttributes>.activities
        if !json.isEmpty && !ActivityAuthorizationInfo().areActivitiesEnabled { return "iOS wyłączył aktywności na żywo" }
        guard !json.isEmpty, ActivityAuthorizationInfo().areActivitiesEnabled,
              let o = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any],
              let id = o["id"] as? String, let ts = o["ts"] as? Double else {
            if !cur.isEmpty { self.logLive("koniec: pusty json z aplikacji") }
            for a in cur { await a.end(nil, dismissalPolicy: .immediate) }
            return nil
        }
        let lvl = UserDefaults(suiteName: group)?.integer(forKey: "liteLvl3") ?? 0
        var faces: [String] = []
        for s in (o["av"] as? [String] ?? []).prefix(3) { faces.append(await saveFace(s) ?? "") }
        if let f0 = faces.first, !f0.isEmpty { UserDefaults(suiteName: group)?.set(f0, forKey: "meFace") }
        let start = Date(timeIntervalSince1970: ts / 1000)
        let st = SquadLiveAttributes.ContentState(
            title: o["t"] as? String ?? "", place: o["pl"] as? String ?? "", cat: o["k"] as? String ?? "",
            start: start, from: start.addingTimeInterval(-2 * 3600), faces: faces,
            people: o["pp"] as? String ?? "", more: o["more"] as? Int ?? 0,
            pre: o["pre"] as? String ?? "", open: o["open"] as? String ?? "", live: o["lv"] as? String ?? "",
            seg: (o["seg"] as? [Double]) ?? [], hi: o["hi"] as? Int ?? 1,
            ini: o["ini"] as? String ?? "", none: ((o["none"] as? Int) ?? 0) == 1, msg1: o["m1"] as? String ?? "", msg2: o["m2"] as? String ?? "",
            cta: o["cta"] as? String ?? "", short: o["sh"] as? String ?? "",
            nxl: (o["nx"] as? String).flatMap { $0.isEmpty ? nil : $0 }, nxt: o["nt"] as? String,
            nxs: (o["ns"] as? Double).flatMap { $0 > 0 ? Date(timeIntervalSince1970: $0 / 1000) : nil },
            lite: lvl)
        // Aktywność nie może być „stale” od razu po starcie (drop już trwa) – wtedy iOS jej nie pokazuje w wyspie.
        let staleAt: Date? = st.none ? nil : (start.timeIntervalSinceNow > 5 ? start : (start.addingTimeInterval(2 * 3600).timeIntervalSinceNow > 5 ? start.addingTimeInterval(2 * 3600) : nil))
        let content = ActivityContent(state: st, staleDate: staleAt)
        for a in cur where a.attributes.id != id { self.logLive("koniec: inny drop"); await a.end(nil, dismissalPolicy: .immediate) }
        if let a = cur.first(where: { $0.attributes.id == id }) {
            await a.update(content)
            self.watch(a)
        } else {
            do {
                let na = try Activity.request(attributes: SquadLiveAttributes(id: id), content: content, pushType: nil)
                self.watch(na)
                // Gdy iOS od razu odrzuca aktywność (np. nie radzi sobie z pełnym wyglądem) – próbuj prostszego wyglądu.
                if lvl < 5 {
                    Task {
                        try? await Task.sleep(nanoseconds: 3_000_000_000)
                        if na.activityState == .dismissed {
                            UserDefaults(suiteName: self.group)?.set(lvl + 1, forKey: "liteLvl3")
                            self.logLive("zniknela przy poziomie \(lvl) – proba poziomu \(lvl + 1)")
                            _ = await self.liveRun(json)
                        } else if lvl > 0 { self.logLive("dziala na poziomie \(lvl)") }
                    }
                }
            } catch { self.logLive("blad " + String(describing: error).prefix(80)); return String(describing: error).prefix(120).description }
        }
        return nil
    }
    #endif

    /// Live Activity „Tydzień” (wykres dropów na 7 dni). json = obiekt albo "" (zakończ).
    @objc func week(_ call: CAPPluginCall) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { call.resolve(); return }
        let json = call.getString("json") ?? ""
        Task {
            let cur = Activity<SquadWeekAttributes>.activities
            guard !json.isEmpty, ActivityAuthorizationInfo().areActivitiesEnabled,
                  let o = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] else {
                for a in cur { await a.end(nil, dismissalPolicy: .immediate) }
                call.resolve(); return
            }
            let ts = o["ts"] as? Double ?? 0
            let start = Date(timeIntervalSince1970: ts / 1000)
            let st = SquadWeekAttributes.ContentState(
                days: o["days"] as? [Int] ?? [], lb: o["lb"] as? [String] ?? [],
                hd: o["hd"] as? String ?? "", pill: o["pill"] as? String ?? "", n: o["n"] as? Int ?? 0,
                nt: o["nt"] as? String ?? "", ni: o["ni"] as? String ?? "", hasNext: ts > 0, start: start,
                pre: o["pre"] as? String ?? "", open: o["open"] as? String ?? "", nid: o["nid"] as? String ?? "")
            let content = ActivityContent(state: st, staleDate: ts > 0 ? start : nil)
            if let a = cur.first {
                await a.update(content)
            } else {
                do { _ = try Activity.request(attributes: SquadWeekAttributes(id: "week"), content: content, pushType: nil) }
                catch { call.resolve(["err": String(describing: error).prefix(120).description]); return }
            }
            call.resolve()
        }
        #else
        call.resolve()
        #endif
    }
}

/// Okno nad paskiem stanu: przepuszcza dotyk, poza samą belką.
final class BannerWindow: UIWindow {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let v = super.hitTest(point, with: event)
        if v === self || v === rootViewController?.view { return nil }
        return v
    }
}

final class BannerAct: NSObject {
    var onTap: (() -> Void)?
    var onSwipe: (() -> Void)?
    @objc func tap() { onTap?() }
    @objc func swipe() { onSwipe?() }
}

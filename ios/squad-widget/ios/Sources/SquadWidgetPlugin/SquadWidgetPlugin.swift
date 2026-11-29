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
        CAPPluginMethod(name: "liveToken", returnType: CAPPluginReturnPromise)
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
        let lvl = UserDefaults(suiteName: group)?.integer(forKey: "liteLvl2") ?? 0
        var faces: [String] = []
        for s in (o["av"] as? [String] ?? []).prefix(3) { faces.append(await saveFace(s) ?? "") }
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
                            UserDefaults(suiteName: self.group)?.set(lvl + 1, forKey: "liteLvl2")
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

import UIKit
import Capacitor
import FirebaseCore
import FBSDKCoreKit
import WebKit
import UserNotifications

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?
    let askDelegate = AskDelegate()

    /// Przechwytuje przyciski „Będziesz na czas?” (wysyła odpowiedź na serwer w tle); wszystko inne przekazuje dalej do wtyczki powiadomień.
    func wrapNotifDelegate() {
        let c = UNUserNotificationCenter.current()
        if c.delegate !== askDelegate { askDelegate.inner = c.delegate; c.delegate = askDelegate }
    }

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let o = FirebaseOptions(googleAppID: "__GOOGLE_APP_ID__", gcmSenderID: "__GCM_SENDER_ID__")
        o.apiKey = "__API_KEY__"
        o.projectID = "__PROJECT_ID__"
        o.clientID = "__CLIENT_ID__"
        o.bundleID = "com.cubemobilegames.squad"
        o.storageBucket = "__STORAGE_BUCKET__"
        FirebaseApp.configure(options: o)
        ApplicationDelegate.shared.application(application, didFinishLaunchingWithOptions: launchOptions)
        // przyciski w powiadomieniu „Będziesz na czas?”: odpowiedź idzie prosto na serwer (bez otwierania aplikacji)
        let lg = String((Locale.preferredLanguages.first ?? "en").prefix(2))
        let ask: [String: [String]] = [
            "pl": ["Na czas", "Spóźnię się", "Nie dotrę", "Tak, wypisz mnie", "Wróć"], "en": ["On time", "Running late", "Can’t make it", "Yes, remove me", "Back"],
            "es": ["A tiempo", "Llegaré tarde", "No llego", "Sí, quítame", "Volver"], "de": ["Pünktlich", "Komme später", "Schaffe es nicht", "Ja, entfernen", "Zurück"],
            "fr": ["À l’heure", "En retard", "Je ne viens pas", "Oui, retirez-moi", "Retour"], "it": ["In orario", "Farò tardi", "Non ce la faccio", "Sì, rimuovimi", "Indietro"],
            "cs": ["Včas", "Zpozdím se", "Nedorazím", "Ano, odeber mě", "Zpět"], "uk": ["Вчасно", "Запізнюся", "Не прийду", "Так, видалити", "Назад"]]
        let L = ask[lg] ?? ask["en"]!
        func act(_ id: String, _ t: String) -> UNNotificationAction { UNNotificationAction(identifier: id, title: t, options: id == "late" ? [.foreground] : []) }
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(identifier: "SQUAD_ASK", actions: [act("in", L[0]), act("late", L[1]), act("out", L[2])], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "SQUAD_LATE", actions: [act("l10", "+10 min"), act("l20", "+20 min"), act("l30", "+30 min")], intentIdentifiers: [], options: []),
            UNNotificationCategory(identifier: "SQUAD_SURE", actions: [act("yes", L[3]), act("back", L[4])], intentIdentifiers: [], options: [])
        ])
        wrapNotifDelegate()
        for d in [0.3, 1.0, 2.5, 5.0] { DispatchQueue.main.asyncAfter(deadline: .now() + d) { [weak self] in self?.wrapNotifDelegate() } }
        // własne cofanie krawędzią działa w aplikacji (JS) – wyłączamy systemowe, bo animacje się dublowały i ekran migał
        for d in [0.2, 0.6, 1.2, 2.5, 5.0] { DispatchQueue.main.asyncAfter(deadline: .now() + d) { [weak self] in self?.disableNativeSwipeBack() } }
        return true
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        disableNativeSwipeBack()
        wrapNotifDelegate()
    }

    private func findWebView(_ v: UIView) -> WKWebView? {
        if let w = v as? WKWebView { return w }
        for s in v.subviews { if let w = findWebView(s) { return w } }
        return nil
    }

    private func disableNativeSwipeBack() {
        for w in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }).flatMap({ $0.windows }) {
            if let wv = findWebView(w), wv.allowsBackForwardNavigationGestures { wv.allowsBackForwardNavigationGestures = false }
        }
    }

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        if ApplicationDelegate.shared.application(app, open: url, options: options) { return true }
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
}

final class AskDelegate: NSObject, UNUserNotificationCenterDelegate {
    var inner: UNUserNotificationCenterDelegate?

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        if let i = inner, i.responds(to: #selector(UNUserNotificationCenterDelegate.userNotificationCenter(_:willPresent:withCompletionHandler:))) {
            i.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler)
        } else { completionHandler([.banner, .sound, .badge]) }
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
        let ui = response.notification.request.content.userInfo, a = response.actionIdentifier
        if response.notification.request.content.categoryIdentifier.hasPrefix("SQUAD_"), a != UNNotificationDefaultActionIdentifier, a != UNNotificationDismissActionIdentifier, a != "late", let tok = ui["tok"] as? String {
            var rq = URLRequest(url: URL(string: "https://squad-push.cubemobilegame.workers.dev/ask")!)
            rq.httpMethod = "POST"; rq.timeoutInterval = 15
            rq.setValue("application/json", forHTTPHeaderField: "Content-Type")
            rq.httpBody = try? JSONSerialization.data(withJSONObject: ["t": tok, "a": a])
            var bg = UIBackgroundTaskIdentifier.invalid
            bg = UIApplication.shared.beginBackgroundTask { UIApplication.shared.endBackgroundTask(bg) }
            func send(_ left: Int) {
                URLSession.shared.dataTask(with: rq) { _, res, err in
                    if (err != nil || (res as? HTTPURLResponse)?.statusCode != 200) && left > 0 { DispatchQueue.global().asyncAfter(deadline: .now() + 1.5) { send(left - 1) }; return }
                    DispatchQueue.main.async { completionHandler(); UIApplication.shared.endBackgroundTask(bg) }
                }.resume()
            }
            send(2)
            return
        }
        if let i = inner { i.userNotificationCenter?(center, didReceive: response, withCompletionHandler: completionHandler) } else { completionHandler() }
    }
}

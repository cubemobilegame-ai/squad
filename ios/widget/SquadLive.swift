import ActivityKit
import WidgetKit
import SwiftUI

// Live Activity „Drop na wyspie”: zwinięta wyspa, rozwinięta wyspa i ekran blokady. Dane przekazuje aplikacja (wtyczka SquadWidget).
// Definicja atrybutów MUSI być identyczna w aplikacji (SquadWidgetPlugin.swift) i tutaj.
struct SquadLiveAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var title: String
        var place: String
        var cat: String
        var start: Date
        var from: Date
        var faces: [String]   // nazwy plików w App Group (la/<nazwa>)
        var people: String    // np. „4 osoby IN”
        var more: Int         // ile osób ponad pokazane twarze
        var pre: String       // „za”
        var open: String      // „Otwórz drop”
        var live: String      // „Trwa”
        var seg: [Double]     // pary (start, koniec) dropów dnia, sekundy epoch
        var hi: Int           // indeks twarzy organizatora w `faces`
        var ini: String       // inicjał organizatora (gdy brak zdjęcia)
        var none: Bool        // brak dropów dziś
        var msg1: String      // „Nie masz na dziś dropów”
        var msg2: String      // „Dołącz lub utwórz drop”
        var cta: String       // „Utwórz drop”
        var short: String     // „Brak”
        var nxl: String? = nil   // „Następny”
        var nxt: String? = nil   // tytuł kolejnego dropa
        var nxs: Date? = nil     // start kolejnego dropa
        var lite: Int? = nil     // poziom uproszczenia wyglądu (0 = pełny)
    }
    var id: String
}

private let laGroup = "group.com.cubemobilegames.squad"
private let laSite = "https://squad-64cd5.web.app"
private let blue = Color(red: 0.31, green: 0.53, blue: 1.0)
private let blueLt = Color(red: 0.50, green: 0.70, blue: 1.0)
private let blueDk = Color(red: 0.18, green: 0.33, blue: 0.84)
private let slate = Color(red: 0.29, green: 0.32, blue: 0.45)
private let peri = Color(red: 0.557, green: 0.608, blue: 0.878)
private let sky = Color(red: 0.435, green: 0.804, blue: 0.973)
private let pillGray = Color(red: 0.47, green: 0.47, blue: 0.52)   // tło pigułki małej wyspy: wyraźnie ciemniejsze niż biel
private let pillLav = Color(red: 0.839, green: 0.78, blue: 0.953)
private let mute = Color(red: 0.60, green: 0.60, blue: 0.66)

private func faceImage(_ n: String) -> UIImage? {
    guard let u = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: laGroup) else { return nil }
    return UIImage(contentsOfFile: u.appendingPathComponent("la").appendingPathComponent(n).path)
}

/// Zdjęcie organizatora: z danych aktywności, a gdy go brak (np. drop uruchomiony z serwera) – ostatnie zdjęcie właściciela zapisane przez aplikację.
private func orgFaceName(_ s: SquadLiveAttributes.ContentState, _ i: Int) -> String? {
    if i < s.faces.count, !s.faces[i].isEmpty, faceImage(s.faces[i]) != nil { return s.faces[i] }
    if s.hi <= 0, let d = UserDefaults(suiteName: laGroup), let m = d.string(forKey: "meFace"), !m.isEmpty, faceImage(m) != nil { return m }
    return nil
}

/// Małe, przycięte do koła zdjęcie (duże obrazy w małej wyspie potrafią się nie wyrenderować).
private func faceSmall(_ n: String, _ pt: CGFloat) -> UIImage? {
    guard let im = faceImage(n), im.size.width > 0, im.size.height > 0 else { return nil }
    let px = pt * 3
    let r = UIGraphicsImageRendererFormat.default()
    r.scale = 1
    r.opaque = false
    return UIGraphicsImageRenderer(size: CGSize(width: px, height: px), format: r).image { _ in
        let rect = CGRect(x: 0, y: 0, width: px, height: px)
        UIBezierPath(ovalIn: rect).addClip()
        let k = max(px / im.size.width, px / im.size.height)
        let w = im.size.width * k, h = im.size.height * k
        im.draw(in: CGRect(x: (px - w) / 2, y: (px - h) / 2, width: w, height: h))
    }
}

@available(iOS 16.2, *)
private struct CompactMin: View {
    let state: SquadLiveAttributes.ContentState
    let stale: Bool
    var body: some View {
        let now = Date()
        Group {
            if stale || state.start <= now.addingTimeInterval(1) {
                Text(state.live).font(.system(size: 15, weight: .heavy)).lineLimit(1).fixedSize()
            } else {
                let mins = max(0, Int(state.start.timeIntervalSince(now) / 60))
                if mins >= 1 {
                    Text(mins >= 600 ? "\(mins / 60) h" : "\(mins) min").lineLimit(1).fixedSize()
                        .font(.system(size: 15, weight: .heavy))
                } else {
                    Text(state.start, style: .timer).monospacedDigit().lineLimit(1).multilineTextAlignment(.center)
                        .frame(width: 36, alignment: .center)
                        .font(.system(size: 15, weight: .heavy))
                }
            }
        }
        .foregroundColor(.white)
        .padding(.vertical, 3).padding(.horizontal, 8)
        .background(Capsule().fill(nbTrack))
    }
}

@available(iOS 16.2, *)
private struct PulseHalo: View {
    var body: some View {
        if #available(iOS 17.0, *) {
            Image(systemName: "circle.fill").font(.system(size: 15)).foregroundColor(blue.opacity(0.28))
                .symbolEffect(.pulse, options: .repeating)
        } else {
            Circle().fill(blue.opacity(0.28)).frame(width: 15, height: 15)
        }
    }
}

@available(iOS 16.2, *)
private struct Dot: View {
    var body: some View {
        Circle().fill(LinearGradient(colors: [blueLt, blue, blueDk], startPoint: .topLeading, endPoint: .bottomTrailing))
            .frame(width: 9, height: 9)
    }
}

@available(iOS 16.2, *)
private struct Faces: View {
    let s: SquadLiveAttributes.ContentState
    let ring: Color
    var size: CGFloat = 38
    var body: some View {
        HStack(spacing: -size * 0.26) {
            ForEach(Array(s.faces.prefix(3).enumerated()), id: \.offset) { i, f in
                Group {
                    if let im = faceImage(f) { Image(uiImage: im).resizable().scaledToFill() }
                    else { Circle().fill(blueDk) }
                }
                .frame(width: size, height: size).clipShape(Circle())
                .overlay(Circle().stroke(ring, lineWidth: 2.5))
                .zIndex(Double(9 - i))
            }
            if s.more > 0 {
                Text("+\(s.more)").font(.system(size: size * 0.34, weight: .heavy)).foregroundColor(.white)
                    .frame(width: size, height: size).background(Circle().fill(blueDk))
                    .overlay(Circle().stroke(ring, lineWidth: 2.5))
            }
        }
    }
}

@available(iOS 16.2, *)
private struct Pill: View {
    let t: String
    var small = false
    var body: some View {
        Text(t).font(.system(size: small ? 12.5 : 15, weight: .semibold)).foregroundColor(Color.white.opacity(0.66))
            .lineLimit(1).padding(.horizontal, small ? 10 : 16).frame(height: small ? 26 : 34)
            .background(Capsule().fill(Color.white.opacity(0.10)))
    }
}

@available(iOS 16.2, *)
private struct Bar: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var thick: CGFloat = 8
    var body: some View {
        let s = ctx.state
        if s.start > Date() && !ctx.isStale {
            ProgressView(timerInterval: s.from...s.start, countsDown: true, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                .progressViewStyle(.linear).tint(blue)
                .scaleEffect(x: 1, y: thick / 4, anchor: .center).frame(height: thick).clipShape(Capsule())
        } else {
            Capsule().fill(blue).frame(height: thick)
        }
    }
}

@available(iOS 16.2, *)
private struct Ring: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var body: some View {
        let s = ctx.state
        if s.start > Date() && !ctx.isStale {
            ProgressView(timerInterval: s.from...s.start, countsDown: true, label: { EmptyView() },
                currentValueLabel: { Text(s.start, style: .timer).font(.system(size: 9.5, weight: .heavy).monospacedDigit()).foregroundColor(blueLt).minimumScaleFactor(0.6).lineLimit(1) })
                .progressViewStyle(.circular).tint(blue).frame(width: 38, height: 38)
        } else {
            Text(s.live).font(.system(size: 13, weight: .bold)).foregroundColor(blueLt)
        }
    }
}

@available(iOS 16.2, *)
private struct TimeTxt: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var size: CGFloat = 14
    var weight: Font.Weight = .bold
    var body: some View {
        let s = ctx.state
        if ctx.isStale || s.start <= Date() {
            Text(s.live).font(.system(size: size, weight: weight)).foregroundColor(blueLt)
        } else {
            (Text(s.pre + " ") + Text(s.start, style: .timer)).font(.system(size: size, weight: weight).monospacedDigit()).foregroundColor(blueLt)
        }
    }
}

private func openBtn(_ s: SquadLiveAttributes.ContentState, _ id: String, chat: Bool) -> some View {
    HStack(spacing: 10) {
        Link(destination: URL(string: laSite + "/d/" + id)!) {
            Text(s.open).font(.system(size: 16, weight: .heavy)).foregroundColor(Color(red: 0.04, green: 0.04, blue: 0.07))
                .frame(maxWidth: .infinity).frame(height: 38).background(Capsule().fill(Color.white))
        }
        if chat {
            Link(destination: URL(string: laSite + "/c/" + id)!) {
                // ta sama ikona czatu co w dolnym menu aplikacji
                ChatIcon().stroke(Color.white, style: StrokeStyle(lineWidth: 1.9 * 24.0 / 24.0, lineCap: .round, lineJoin: .round))
                    .frame(width: 22, height: 22).frame(width: 38, height: 38).background(Circle().fill(Color.white.opacity(0.12)))
            }
        }
    }
}

/// Ikona czatu z menu (viewBox 24): zaokrąglony prostokąt + ogonek + dwie linie tekstu.
private struct ChatIcon: Shape {
    func path(in r: CGRect) -> Path {
        let k = r.width / 24
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * k, y: r.minY + y * k) }
        var d = Path()
        d.addRoundedRect(in: CGRect(x: r.minX + 3.5 * k, y: r.minY + 4 * k, width: 17 * k, height: 13 * k), cornerSize: CGSize(width: 4 * k, height: 4 * k))
        d.move(to: p(8, 20.5)); d.addLine(to: p(11, 17))
        d.move(to: p(7.5, 9)); d.addLine(to: p(16.5, 9))
        d.move(to: p(7.5, 12.5)); d.addLine(to: p(13, 12.5))
        return d
    }
}

@available(iOS 16.2, *)
private struct LiveBody: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    let ring: Color
    let chat: Bool
    var body: some View {
        let s = ctx.state
        VStack(alignment: .leading, spacing: 0) {
            Text(s.title).font(.system(size: 24, weight: .heavy)).foregroundColor(.white).lineLimit(1).minimumScaleFactor(0.6)
            TimeTxt(ctx: ctx, size: 15).padding(.top, 3)
            Bar(ctx: ctx, thick: 8).padding(.top, 12)
            openBtn(s, ctx.attributes.id, chat: chat).padding(.top, 12)
        }
    }
}

@available(iOS 16.2, *)
struct SquadLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SquadLiveAttributes.self) { ctx in
            Group { if (ctx.state.lite ?? 0) >= 5 { SimpleBody(ctx: ctx) } else if ctx.state.none { NoneBody(ctx: ctx) } else { DropBody(ctx: ctx) } }
                .padding(.horizontal, 20).padding(.vertical, 15)
                .widgetURL(URL(string: laSite + (ctx.state.none ? "" : "/d/" + ctx.attributes.id)))
                .activityBackgroundTint(Color.black.opacity(0.22))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    if ctx.state.none { Text("SQUAD").font(.system(size: 12.5, weight: .semibold)).tracking(2).foregroundColor(lav).padding(.leading, 12) }
                    else { Text("Squad").font(.system(size: 13, weight: .bold)).foregroundColor(Color.white.opacity(0.5)).lineLimit(1).padding(.leading, 12) }
                }
                DynamicIslandExpandedRegion(.trailing) {
                    if ctx.state.none { Color.clear.frame(width: 1, height: 1) }
                    else { PeopleTxt(s: ctx.state, op: 0.5).padding(.trailing, 12) }
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if (ctx.state.lite ?? 0) >= 5 { SimpleBody(ctx: ctx) }
                    else if ctx.state.none { NoneBody(ctx: ctx, island: true).padding(.horizontal, 12).padding(.top, 0).padding(.bottom, 0) }
                    else { DropBody(ctx: ctx, island: true).padding(.horizontal, 12).padding(.top, 8).padding(.bottom, 12) }
                }
            } compactLeading: {
                if ctx.state.none {
                    HStack(spacing: 5) {
                        IconDot(size: 24, plain: (ctx.state.lite ?? 0) >= 1).layoutPriority(2)
                        Text("Drop").font(.system(size: 15, weight: .semibold)).foregroundColor(lav)
                            .lineLimit(1).layoutPriority(0)
                    }
                } else {
                    OrgAvatar(s: ctx.state, size: 26, plain: (ctx.state.lite ?? 0) >= 1).frame(maxWidth: .infinity, alignment: .trailing)
                }
            } compactTrailing: {
                if ctx.state.none {
                    Text(ctx.state.short).font(.system(size: 15, weight: .heavy)).foregroundColor(Color(red: 0.08, green: 0.04, blue: 0.15))
                        .lineLimit(1).fixedSize().padding(.vertical, 5).padding(.horizontal, 10).background(Capsule().fill(pillLav))
                        .frame(maxWidth: .infinity, alignment: .leading)
                } else {
                    CompactMin(state: ctx.state, stale: ctx.isStale)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
            } minimal: {
                if ctx.state.none { IconDot(size: 24, plain: (ctx.state.lite ?? 0) >= 1) }
                else { AppCross(size: 24) }
            }
            .widgetURL(URL(string: laSite + (ctx.state.none ? "" : "/d/" + ctx.attributes.id)))
        }
    }
}

@available(iOS 16.2, *)
private struct PeriTime: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    private let size: CGFloat = 16.7
    var body: some View {
        let s = ctx.state
        let now = Date()
        if ctx.isStale || s.start <= now.addingTimeInterval(1) {
            Text(s.live).font(.system(size: size, weight: .medium)).foregroundColor(peri)
        } else {
            let mins = max(0, Int(s.start.timeIntervalSince(now) / 60))
            let digits = CGFloat(String(mins).count)
            if mins >= 180 {
                Text(cap(s.pre) + " " + String(mins / 60) + " h")
                    .font(.system(size: size, weight: .medium)).foregroundColor(peri).lineLimit(1).truncationMode(.tail)
            } else {
            HStack(spacing: 4) {
                Text(cap(s.pre)).lineLimit(1).fixedSize()
                Text(s.start, style: .relative).monospacedDigit().lineLimit(1)
            }
            .font(.system(size: size, weight: .medium)).foregroundColor(peri)
            .frame(maxWidth: .infinity, alignment: .leading).clipped()
            }
        }
    }
}

@available(iOS 16.2, *)
private struct PeriClock: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var body: some View {
        Text(ctx.state.start, style: .time).font(.system(size: 16.7, weight: .medium).monospacedDigit()).foregroundColor(peri)
    }
}

private let barTrack = Color(red: 0.198, green: 0.203, blue: 0.272)   // tor: ciemny granat, +20% jaśniejszy
private let barDone = Color(red: 0.257, green: 0.264, blue: 0.354)    // przebyta droga: 30% jaśniejsza od toru
private let barDrop = Color(red: 0.749, green: 1.0, blue: 0.31)          // dropy: seledyn jak przycisk „Next”
private let barDropOver = Color(red: 0.55, green: 0.76, blue: 0.20)   // nakładanie się dropów: ciemniejszy seledyn

/// Oś czasu dnia: jasny fiolet = minęło, odcinki = dropy (jeden mocny fiolet), twoja fotka = „teraz”.
@available(iOS 16.2, *)
private struct TimelineBar: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var thick: CGFloat = 13
    var knob: CGFloat = 28
    var body: some View {
        let s = ctx.state
        // oś całego dnia: od północy do północy (w czasie urządzenia)
        let t0 = Calendar.current.startOfDay(for: s.start).timeIntervalSince1970
        let span: Double = 86400
        let nowF = min(max((Date().timeIntervalSince1970 - t0) / span, 0), 1)
        GeometryReader { g in
            let w = g.size.width
            ZStack(alignment: .leading) {
                Capsule().fill(barTrack).frame(height: thick)
                Capsule().fill(barDone).frame(width: max(thick, w * nowF), height: thick)
                ForEach(0..<(s.seg.count / 2), id: \.self) { i in
                    let a = min(max((s.seg[2 * i] - t0) / span, 0), 1)
                    let b = min(max((s.seg[2 * i + 1] - t0) / span, 0), 1)
                    Capsule().fill(barDrop)
                        .frame(width: max(thick, w * (b - a)), height: thick).offset(x: min(w * a, w - max(thick, w * (b - a))))
                }
                // miejsca nakładania się dropów: lekko ciemniejszy seledyn
                ForEach(0..<(s.seg.count / 2), id: \.self) { i in
                    ForEach(0..<(s.seg.count / 2), id: \.self) { j in
                        let lo = max(s.seg[2 * i], s.seg[2 * j]), hi = min(s.seg[2 * i + 1], s.seg[2 * j + 1])
                        if j > i && hi > lo {
                            let a = min(max((lo - t0) / span, 0), 1), b = min(max((hi - t0) / span, 0), 1)
                            Capsule().fill(barDropOver).frame(width: max(2, w * (b - a)), height: thick).offset(x: min(w * a, w - max(2, w * (b - a))))
                        }
                    }
                }
                HostDot(s: s, idx: 0, size: knob)
                    .offset(x: min(max(w * nowF - knob / 2, 0), w - knob))
            }
            .frame(height: knob)
        }
        .frame(height: knob)
    }
}

@available(iOS 16.2, *)
private struct HostDot: View {
    let s: SquadLiveAttributes.ContentState
    var idx = 0
    var size: CGFloat = 36
    var body: some View {
        Group {
            if idx < s.faces.count, let im = faceImage(s.faces[idx]) {
                Image(uiImage: im).resizable().scaledToFill()
            } else if !s.ini.isEmpty {
                Text(s.ini).font(.system(size: size * 0.5, weight: .heavy)).foregroundColor(peri)
            } else {
                Image(systemName: "person.fill").font(.system(size: size * 0.45)).foregroundColor(peri)
            }
        }
        .frame(width: size, height: size).background(slate).clipShape(Circle())
    }
}

/// Mała wyspa: pierścień czasu z kropką (same kształty – rysuje się zawsze, niezależnie od zdjęć).
@available(iOS 16.2, *)
private struct CompactFace: View {
    let s: SquadLiveAttributes.ContentState
    var body: some View {
        ZStack {
            Circle().stroke(Color(red: 0.17, green: 0.17, blue: 0.23), lineWidth: 3.5)
            Circle().trim(from: 0, to: 0.67).stroke(Color(red: 0.54, green: 0.59, blue: 0.91), style: StrokeStyle(lineWidth: 3.5, lineCap: .butt))
                .rotationEffect(.degrees(-90))
            Circle().fill(Color(red: 0.67, green: 0.71, blue: 1.0)).frame(width: 7, height: 7)
        }
        .frame(width: 22, height: 22)
    }
}

@available(iOS 16.2, *)
private struct IslandBottom: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var body: some View {
        let s = ctx.state
        VStack(alignment: .leading, spacing: 12) {
            TimelineBar(ctx: ctx)
            HStack(spacing: 12) {
                HostDot(s: s, idx: s.hi, size: 32)
                Text(s.title).font(.system(size: 20, weight: .bold)).foregroundColor(.white)
                    .lineLimit(1).truncationMode(.tail).layoutPriority(1).frame(maxWidth: .infinity, alignment: .leading)
                Link(destination: URL(string: laSite + "/d/" + ctx.attributes.id)!) {
                    Text(s.open).font(.system(size: 16, weight: .bold)).foregroundColor(Color(red: 0.04, green: 0.04, blue: 0.07))
                        .lineLimit(1).truncationMode(.tail).padding(.horizontal, 16).frame(minWidth: 96).frame(height: 36).background(Capsule().fill(Color.white))
                }
            }
        }
    }
}

// ---------- Live Activity „Tydzień”: wykres dropów na 7 dni (osobna, opcjonalna aktywność) ----------
struct SquadWeekAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var days: [Int]       // liczba dropów w kolejnych 7 dniach (0 = dziś)
        var lb: [String]      // podpisy dni
        var hd: String        // „Ten tydzień”
        var pill: String      // „2 dziś”
        var n: Int            // dropów dziś
        var nt: String        // tytuł najbliższego dropa
        var ni: String        // „dziś 20:00”
        var hasNext: Bool
        var start: Date       // start najbliższego dropa
        var pre: String       // „za”
        var open: String      // „Otwórz drop”
        var nid: String       // id najbliższego dropa
    }
    var id: String
}

@available(iOS 16.2, *)
private struct WeekBars: View {
    let s: SquadWeekAttributes.ContentState
    var count = 7
    var bar: CGFloat = 20
    var unit: CGFloat = 8.5
    var base: CGFloat = 5
    var labels = true
    var spread = true
    var body: some View {
        HStack(alignment: .bottom, spacing: spread ? 0 : 3) {
            ForEach(0..<min(count, s.days.count), id: \.self) { i in
                VStack(spacing: 4) {
                    RoundedRectangle(cornerRadius: bar * 0.32, style: .continuous)
                        .fill(i == 0 ? blue : Color.white.opacity(0.22))
                        .frame(width: bar, height: base + CGFloat(min(s.days[i], 4)) * unit)
                    if labels {
                        Text(i < s.lb.count ? s.lb[i] : "")
                            .font(.system(size: 11, weight: i == 0 ? .heavy : .bold))
                            .foregroundColor(i == 0 ? .white : mute).lineLimit(1).minimumScaleFactor(0.7)
                    }
                }
                .frame(maxWidth: spread ? .infinity : nil)
            }
        }
    }
}

@available(iOS 16.2, *)
private struct WeekPill: View {
    let t: String
    var size: CGFloat = 14
    var body: some View {
        Text(t).font(.system(size: size, weight: .heavy)).foregroundColor(.white).lineLimit(1).fixedSize()
            .padding(.vertical, 4).padding(.horizontal, 10).background(Capsule().fill(blue))
    }
}

@available(iOS 16.2, *)
private struct WeekNext: View {
    let ctx: ActivityViewContext<SquadWeekAttributes>
    var body: some View {
        let s = ctx.state
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 1) {
                Text(s.nt).font(.system(size: 15, weight: .heavy)).foregroundColor(.white).lineLimit(1)
                if !ctx.isStale && s.start > Date() && s.start < Date().addingTimeInterval(7200) {
                    (Text(s.ni + " · " + s.pre + " ") + Text(s.start, style: .timer))
                        .font(.system(size: 12.5, weight: .bold).monospacedDigit()).foregroundColor(mute).lineLimit(1)
                } else {
                    Text(s.ni).font(.system(size: 12.5, weight: .bold)).foregroundColor(mute).lineLimit(1)
                }
            }
            Spacer(minLength: 6)
            Link(destination: URL(string: laSite + "/d/" + s.nid)!) {
                Text(s.open).font(.system(size: 14, weight: .heavy)).foregroundColor(Color(red: 0.04, green: 0.04, blue: 0.07))
                    .lineLimit(1).padding(.horizontal, 16).frame(height: 32).background(Capsule().fill(Color.white))
            }
        }
    }
}

@available(iOS 16.2, *)
struct SquadWeekActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SquadWeekAttributes.self) { ctx in
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text(ctx.state.hd).font(.system(size: 17, weight: .heavy)).foregroundColor(.white).lineLimit(1)
                    Spacer(minLength: 8)
                    WeekPill(t: ctx.state.pill)
                }
                WeekBars(s: ctx.state).padding(.top, 6)
                if ctx.state.hasNext { WeekNext(ctx: ctx).padding(.top, 8) }
            }
            .padding(.horizontal, 18).padding(.vertical, 12)
            .activityBackgroundTint(Color(red: 0.10, green: 0.10, blue: 0.13))
            .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Text(ctx.state.hd).font(.system(size: 17, weight: .heavy)).foregroundColor(.white).lineLimit(1).padding(.leading, 12)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    WeekPill(t: ctx.state.pill).padding(.trailing, 12)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    WeekBars(s: ctx.state, bar: 24, unit: 7, base: 5).padding(.horizontal, 12).padding(.top, 0).padding(.bottom, 0)
                }
            } compactLeading: {
                WeekBars(s: ctx.state, count: 5, bar: 6, unit: 4, base: 4, labels: false, spread: false)
                    .frame(width: 72, alignment: .leading)
            } compactTrailing: {
                WeekPill(t: ctx.state.pill, size: 14).frame(width: 72, alignment: .trailing)
            } minimal: {
                Text(ctx.state.n > 0 ? "\(ctx.state.n)" : "·").font(.system(size: 13, weight: .heavy)).foregroundColor(.white)
                    .frame(width: 22, height: 22).background(Circle().fill(blue))
            }
            .widgetURL(URL(string: laSite + (ctx.state.hasNext ? "/d/" + ctx.state.nid : "")))
        }
    }
}

private func firstWord(_ t: String) -> String { t.split(separator: " ").first.map(String.init) ?? t }
private func cap(_ t: String) -> String { t.prefix(1).uppercased() + t.dropFirst() }

/// Najprostszy wygląd (zapas, gdy iOS odrzuca pełny).
@available(iOS 16.2, *)
private struct SimpleBody: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(ctx.state.title).font(.system(size: 18, weight: .bold)).foregroundColor(.white).lineLimit(1)
            HStack(spacing: 6) {
                Text(ctx.state.pre).foregroundColor(Color.white.opacity(0.7))
                Text(ctx.state.start, style: .relative).monospacedDigit().foregroundColor(.white)
            }
            .font(.system(size: 16, weight: .semibold))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// ---------- styl „perła”: czarne tło, fioletowa linia, perła jako znacznik czasu ----------
private let lav = Color(red: 0.741, green: 0.655, blue: 0.867)
private let pearlWhite = Color(red: 0.984, green: 0.953, blue: 1.0)
private let violTrack = Color(red: 0.169, green: 0.129, blue: 0.251)
private let btnInk = Color(red: 0.082, green: 0.039, blue: 0.149)
private let iconFillB64 = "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"

private func iconFillImage() -> UIImage? {
    guard let d = Data(base64Encoded: iconFillB64) else { return nil }
    return UIImage(data: d)
}

/// Kółko w stylu ikony aplikacji (świetlne pasy) – tylko w małej wyspie.
@available(iOS 16.2, *)
private struct IconDot: View {
    var size: CGFloat = 24
    var plain = false
    var body: some View {
        Group {
            if !plain, let im = iconFillImage() { Image(uiImage: im).resizable().scaledToFill() }
            else { Circle().fill(lav) }
        }
        .frame(width: size, height: size).clipShape(Circle())
    }
}

private let nbTrack = Color(red: 0.165, green: 0.165, blue: 0.184)
private let barGreenA = Color(red: 0.122, green: 0.616, blue: 0.333)
private let barGreenB = Color(red: 0.204, green: 0.824, blue: 0.482)
private let appCrossB64 = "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"

private func crossImage() -> UIImage? {
    guard let d = Data(base64Encoded: appCrossB64) else { return nil }
    return UIImage(data: d)
}

/// Logo aplikacji (sam krzyżyk, bez tła).
@available(iOS 16.2, *)
private struct AppCross: View {
    var size: CGFloat = 28
    var body: some View {
        Group {
            if let im = crossImage() { Image(uiImage: im).resizable().scaledToFit() } else { Color.clear }
        }
        .frame(width: size, height: size)
    }
}

/// Zdjęcie organizatora (albo jego inicjał).
@available(iOS 16.2, *)
private struct OrgAvatar: View {
    let s: SquadLiveAttributes.ContentState
    var size: CGFloat = 36
    var plain = false
    var body: some View {
        let i = (s.hi >= 0 && s.hi < s.faces.count) ? s.hi : 0
        Group {
            if !plain, let nm = orgFaceName(s, i), let im = faceSmall(nm, size) {
                Image(uiImage: im).resizable().renderingMode(.original).scaledToFit()
            } else {
                ZStack {
                    Circle().fill(lav)
                    Text(s.ini).font(.system(size: size * 0.45, weight: .bold)).foregroundColor(btnInk)
                }
            }
        }
        .frame(width: size, height: size).clipShape(Circle())
    }
}

/// Biały okrągły przycisk ze strzałką.
@available(iOS 16.2, *)
private struct ArrowBtn: View {
    var size: CGFloat = 38
    var body: some View {
        ZStack {
            Circle().fill(Color.white)
            Image(systemName: "arrow.up.right").font(.system(size: size * 0.4, weight: .heavy)).foregroundColor(.black)
        }
        .frame(width: size, height: size)
    }
}

/// Szerokość napisu w pigułce (system rozciąga napis z licznikiem na całą szerokość, więc dopasowujemy ją ręcznie do długości tekstu).
@available(iOS 16.2, *)
private func chipTextW(_ ctx: ActivityViewContext<SquadLiveAttributes>, _ size: CGFloat) -> CGFloat {
    let k = size * 0.5
    let secs = ctx.state.start.timeIntervalSinceNow
    if ctx.isStale || secs <= 1 { return k * 4 }
    let mins = Int(secs / 60)
    if mins >= 180 { return k * 7 }
    if mins >= 100 { return k * 11 }
    if mins >= 10 { return k * 10 }
    return k * 4.7
}

/// Pigułka z kalendarzem i odliczaniem („za 26 min 55 s”).
@available(iOS 16.2, *)
private struct CountChip: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var size: CGFloat = 13
    var body: some View {
        StatusTxt(ctx: ctx).frame(width: chipTextW(ctx, size), alignment: .center)
            .font(.system(size: size, weight: .bold)).foregroundColor(.white)
            .padding(.horizontal, 10).frame(height: size + 10)
            .background(Capsule().fill(Color.white.opacity(0.26)))
    }
}

/// Kulka na pasku (bez poświaty).
@available(iOS 16.2, *)
private struct PearlGlyph: View {
    var w: CGFloat = 26
    var h: CGFloat = 26
    var simple = false
    var body: some View {
        if simple {
            Circle().fill(Color.white).frame(width: w, height: h)
        } else {
            Circle()
                .fill(RadialGradient(gradient: Gradient(stops: [
                    .init(color: Color.white, location: 0),
                    .init(color: Color(red: 0.918, green: 1.0, blue: 0.949), location: 0.35),
                    .init(color: Color(red: 0.71, green: 0.94, blue: 0.81), location: 0.7),
                    .init(color: Color(red: 0.435, green: 0.863, blue: 0.627), location: 1)]),
                    center: UnitPoint(x: 0.34, y: 0.26), startRadius: 0, endRadius: w * 0.85))
                .frame(width: w, height: h)
        }
    }
}

/// Układ bez GeometryReader: mode 0 = wypełnienie (od lewej do środka kulki), mode 1 = kulka wyśrodkowana na pozycji f.
@available(iOS 16.2, *)
private struct FracLayout: Layout {
    var f: CGFloat
    var mode: Int
    var thick: CGFloat = 10
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout Void) -> CGSize {
        CGSize(width: proposal.width ?? 120, height: mode == 1 ? 26 : thick)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout Void) {
        let w = bounds.width
        let pw: CGFloat = 26
        let px = pw / 2 + max(0, w - pw) * f
        if mode == 1 {
            for sv in subviews {
                sv.place(at: CGPoint(x: bounds.minX + px, y: bounds.midY), anchor: .center, proposal: ProposedViewSize(width: pw, height: 26))
            }
        } else if subviews.count > 0 {
            subviews[0].place(at: CGPoint(x: bounds.minX, y: bounds.midY), anchor: .leading, proposal: ProposedViewSize(width: max(thick, px), height: thick))
        }
    }
}

/// Zielony pasek postępu: lewa strona = start paska, prawa = start dropa; kulka pokazuje „teraz”.
@available(iOS 16.2, *)
private struct PearlBar: View {
    let from: Date
    let to: Date
    var thick: CGFloat = 10
    var lvl = 0
    var glass = false
    var body: some View {
        let total = max(60, to.timeIntervalSince(from))
        let f = CGFloat(min(max(Date().timeIntervalSince(from) / total, 0), 1))
        ZStack {
            Capsule().fill(glass ? Color.white.opacity(0.22) : nbTrack).frame(height: thick)
            if glass {
                FracLayout(f: f, mode: 0, thick: thick) {
                    Capsule().fill(lvl >= 2 ? AnyShapeStyle(Color.white.opacity(0.85)) : AnyShapeStyle(LinearGradient(colors: [Color.white.opacity(0.55), Color.white.opacity(0.92)], startPoint: .leading, endPoint: .trailing)))
                }
                .frame(height: thick)
            } else if lvl >= 2 {
                FracLayout(f: f, mode: 0, thick: thick) {
                    Capsule().fill(barGreenB)
                }
                .frame(height: thick)
            } else {
                FracLayout(f: f, mode: 0, thick: thick) {
                    Capsule().fill(LinearGradient(colors: [barGreenA, barGreenB], startPoint: .leading, endPoint: .trailing))
                }
                .frame(height: thick)
            }
            FracLayout(f: f, mode: 1) {
                PearlGlyph(w: 26, h: 26, simple: true)
            }
            .frame(height: 26)
        }
        .frame(height: 26)
    }
}

/// Duży napis „Za 30 min” / „Trwa”.
@available(iOS 16.2, *)
private struct Headline: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var island = false
    var body: some View {
        let s = ctx.state
        let now = Date()
        Group {
            if ctx.isStale || s.start <= now.addingTimeInterval(1) {
                Text(s.live)
            } else {
                let mins = max(0, Int(s.start.timeIntervalSince(now) / 60))
                if mins >= 180 {
                    Text(cap(s.pre) + " " + String(mins / 60) + " h")
                } else {
                    HStack(spacing: 8) {
                        Text(cap(s.pre)).lineLimit(1).fixedSize()
                        Text(s.start, style: .relative).monospacedDigit().lineLimit(1)
                    }
                }
            }
        }
        .font(.system(size: island ? 28 : 33, weight: .bold)).foregroundColor(pearlWhite)
        .lineLimit(1).minimumScaleFactor(0.6)
    }
}

@available(iOS 16.2, *)
private struct OpenBtn: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var body: some View {
        Link(destination: URL(string: laSite + "/d/" + ctx.attributes.id) ?? URL(string: laSite)!) {
            Text(ctx.state.open).font(.system(size: 16, weight: .bold)).foregroundColor(btnInk)
                .lineLimit(1).truncationMode(.tail).padding(.horizontal, 18).frame(minWidth: 96).frame(height: 36)
                .background(Capsule().fill(pearlWhite))
        }
    }
}

/// Mały status: „Trwa” albo „Za 26 min …” (odlicza system).
@available(iOS 16.2, *)
private struct StatusTxt: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var body: some View {
        let s = ctx.state
        let now = Date()
        Group {
            if ctx.isStale || s.start <= now.addingTimeInterval(1) {
                Text(s.live)
            } else {
                let mins = max(0, Int(s.start.timeIntervalSince(now) / 60))
                if mins >= 180 {
                    Text(s.pre + " " + String(mins / 60) + " h")
                } else if mins >= 10 {
                    Text(s.pre + " " + String(mins) + " min")
                } else {
                    Text(s.start, style: .timer).monospacedDigit().lineLimit(1)
                }
            }
        }
        .lineLimit(1)
    }
}

/// „5 osób in” (liczba osób w dropie; „in” na zielono). Gdy brak liczby – nic.
@available(iOS 16.2, *)
private struct PeopleTxt: View {
    let s: SquadLiveAttributes.ContentState
    var op: Double = 0.62
    var body: some View {
        let d = s.people.prefix(while: { $0.isNumber })
        if let n = Int(d) {
            let last = n % 10
            let tail = n % 100
            let plural = (last >= 2 && last <= 4 && !(tail >= 12 && tail <= 14)) ? "osoby" : "osób"
            let w = s.pre == "za" ? (n == 1 ? "osoba" : plural) : ""
            HStack(spacing: 3) {
                Text(w.isEmpty ? String(n) : String(n) + " " + w).foregroundColor(Color.white.opacity(op))
                Text("in").foregroundColor(Color(red: 0.294, green: 0.71, blue: 0.427))
            }
            .font(.system(size: 13, weight: .bold)).lineLimit(1).fixedSize()
        }
    }
}

/// Treść dropa w stylu karty: (pigułka z odliczaniem + logo – tylko blokada), tytuł, (miejsce – tylko blokada), pasek postępu + organizator + strzałka.
@available(iOS 16.2, *)
private struct DropBody: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var island = false
    var body: some View {
        let s = ctx.state
        let lv = s.lite ?? 0
        VStack(alignment: .leading, spacing: island ? 16 : 10) {
            if !island {
                HStack(alignment: .center, spacing: 8) {
                    Text("Squad").font(.system(size: 13, weight: .bold)).foregroundColor(Color.white.opacity(0.62)).lineLimit(1)
                    Spacer(minLength: 8)
                    PeopleTxt(s: s, op: 0.62)
                }
            }
            if lv < 4 {
                PearlBar(from: s.from, to: s.start, thick: 10, lvl: lv, glass: !island).frame(maxWidth: .infinity)
            }
            HStack(alignment: .center, spacing: 11) {
                if lv < 3 { OrgAvatar(s: s, size: island ? 26.4 : 33, plain: lv >= 1) }
                Text(s.title).font(.system(size: island ? 27 : 25, weight: .heavy)).tracking(-0.4).foregroundColor(.white)
                    .lineLimit(1).truncationMode(.tail).frame(maxWidth: .infinity, alignment: .leading)
                CountChip(ctx: ctx, size: 14.5).layoutPriority(1)
            }
            if !island && !s.place.isEmpty {
                Text(s.place).font(.system(size: 15, weight: .medium)).foregroundColor(Color.white.opacity(0.72))
                    .lineLimit(1).truncationMode(.tail)
            }
        }
    }
}


/// Stan „brak dropów dziś”: komunikat, oś dnia z perłą i przycisk „Utwórz drop”.
@available(iOS 16.2, *)
private struct NoneBody: View {
    let ctx: ActivityViewContext<SquadLiveAttributes>
    var island = false
    private func btn(_ s: SquadLiveAttributes.ContentState) -> some View {
        Link(destination: URL(string: laSite + "/new") ?? URL(string: laSite)!) {
            HStack(spacing: 6) {
                Image(systemName: "plus").font(.system(size: 14, weight: .heavy))
                Text(s.cta).font(.system(size: 16, weight: .bold)).lineLimit(1).truncationMode(.tail)
            }
            .foregroundColor(btnInk)
            .padding(.leading, 12).padding(.trailing, 16).frame(height: 36).background(Capsule().fill(pearlWhite))
        }
    }
    var body: some View {
        let s = ctx.state
        if island {
            VStack(alignment: .leading, spacing: 0) {
                Text(s.msg1).font(.system(size: 27, weight: .bold)).foregroundColor(pearlWhite).lineLimit(1).minimumScaleFactor(0.55)
                Text(s.msg2).font(.system(size: 14, weight: .regular)).foregroundColor(Color.white.opacity(0.55)).lineLimit(1).padding(.top, 6)
                HStack { Spacer(minLength: 0); btn(s) }.padding(.top, 14)
            }
        } else {
            VStack(alignment: .leading, spacing: 9) {
                VStack(alignment: .leading, spacing: 3) {
                    Text("SQUAD").font(.system(size: 12.5, weight: .semibold)).tracking(2).foregroundColor(lav)
                    Text(s.msg1).font(.system(size: 28, weight: .bold)).foregroundColor(pearlWhite).lineLimit(1).minimumScaleFactor(0.55)
                }
                HStack(alignment: .center, spacing: 12) {
                    Text(s.msg2).font(.system(size: 14, weight: .regular)).foregroundColor(Color.white.opacity(0.55)).lineLimit(2).layoutPriority(1)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    btn(s)
                }
            }
        }
    }
}

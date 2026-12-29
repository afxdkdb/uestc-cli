import SwiftUI
import WidgetKit

struct CampusEntry: TimelineEntry {
    let date: Date
    let snapshot: CampusSnapshot?
    var sample = false
}

struct CampusProvider: TimelineProvider {
    func placeholder(in context: Context) -> CampusEntry {
        let now = Date()
        let example = CampusSnapshot(widget: true, events: [
            .init(start: Int64(now.addingTimeInterval(1800).timeIntervalSince1970 * 1000), kind: .class,
                  name: "示例课程", place: "教学楼"),
            .init(start: Int64(now.addingTimeInterval(86400).timeIntervalSince1970 * 1000), kind: .exam,
                  name: "示例考试", place: "教学楼")
        ], scheduleAt: 0, examsAt: 0, power: "32.5", balance: "36.00")
        return CampusEntry(date: now, snapshot: example, sample: true)
    }

    func getSnapshot(in context: Context, completion: @escaping (CampusEntry) -> Void) {
        let now = Date()
        completion(context.isPreview ? placeholder(in: context) :
                    CampusEntry(date: now, snapshot: CampusStore.read(at: now)?.0))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CampusEntry>) -> Void) {
        let now = Date()
        guard let (data, expiry) = CampusStore.read(at: now) else {
            let hidden = CampusEntry(date: now, snapshot: nil)
            completion(Timeline(entries: [hidden], policy: .after(now.addingTimeInterval(1800))))
            return
        }
        let entries = data.changes(after: now, until: expiry).map {
            CampusEntry(date: $0, snapshot: $0 < expiry ? data : nil)
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

struct CampusCard: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    let entry: CampusEntry

    private var tint: Color {
        scheme == .dark ? Color(red: 0.78, green: 0.74, blue: 1) : Color(red: 0.29, green: 0.21, blue: 0.73)
    }

    private func time(_ date: Date, format: String = "HH:mm") -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = CampusSnapshot.calendar.timeZone
        formatter.dateFormat = format
        return formatter.string(from: date)
    }

    private func stamp(_ ms: Int64) -> String {
        ms == 0 ? "未同步" : time(Date(timeIntervalSince1970: Double(ms) / 1000), format: "MM-dd HH:mm")
    }

    private func event(_ item: CampusSnapshot.Item?, title: String, icon: String) -> some View {
        HStack(spacing: 5) {
            Image(systemName: icon).frame(width: 15).foregroundStyle(tint)
            Text(title).foregroundStyle(.secondary)
            if let item = item {
                Text(time(item.date, format: CampusSnapshot.calendar.isDate(item.date, inSameDayAs: entry.date)
                          ? "HH:mm" : "MM-dd HH:mm")).monospacedDigit()
                Text(item.name ?? "").fontWeight(.medium)
                Text(item.place ?? "").foregroundStyle(.secondary)
            } else {
                Text("暂无后续安排").foregroundStyle(.secondary)
            }
        }.font(.caption).lineLimit(1)
    }

    @ViewBuilder
    private func content(_ data: CampusSnapshot) -> some View {
        let next = data.next(.class, after: entry.date)
        if family == .systemSmall {
            if let next = next {
                Text(next.name ?? "课程").font(.headline).lineLimit(1)
                Text(time(next.date, format: "MM-dd HH:mm")).font(.caption).monospacedDigit()
                Text(next.place ?? "").font(.caption).foregroundStyle(.secondary).lineLimit(1)
                if next.date.timeIntervalSince(entry.date) < 86400 {
                    Text(timerInterval: entry.date...next.date, countsDown: true)
                        .font(.subheadline.bold()).monospacedDigit().foregroundStyle(tint)
                }
            } else {
                Text("暂无后续课次").font(.subheadline.bold())
                Text("轻触查看课表").font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            Text("课表 " + stamp(data.scheduleAt)).font(.caption2).foregroundStyle(.secondary)
        } else {
            let classes = data.today(.class, on: entry.date)
            let count = data.today(.task, on: entry.date).count
            HStack {
                Text(classes.isEmpty && data.scheduleAt == 0 ? "课表未同步" : "今日 \(classes.count) 节课")
                Text("·  \(count) 项待办")
            }.font(.headline).lineLimit(1)
            event(next, title: "下节", icon: "book.closed")
            event(data.next(.exam, after: entry.date), title: "考试", icon: "calendar")
            if family == .systemLarge {
                Divider().padding(.vertical, 4)
                Text("今日课表").font(.caption.bold()).foregroundStyle(tint)
                if classes.isEmpty { Text("今天还没有课程记录").font(.caption).foregroundStyle(.secondary) }
                ForEach(Array(classes.prefix(5).enumerated()), id: \.offset) { _, lesson in
                    HStack(spacing: 8) {
                        Text(time(lesson.date)).monospacedDigit().foregroundStyle(tint)
                        Text(lesson.name ?? "")
                        Spacer(minLength: 0)
                        Text(lesson.place ?? "").foregroundStyle(.secondary)
                    }.font(.caption).lineLimit(1)
                }
                if classes.count > 5 { Text("另有 \(classes.count - 5) 节，轻触查看").font(.caption2) }
                Spacer(minLength: 0)
                HStack {
                    Label(data.power.isEmpty ? "余电 —" : "余电 \(data.power) 度", systemImage: "bolt.fill")
                    Spacer(minLength: 4)
                    Label(data.balance.isEmpty ? "余额 —" : "余额 ¥\(data.balance)", systemImage: "creditcard.fill")
                }.font(.caption.bold()).foregroundStyle(tint).lineLimit(1)
            }
            Spacer(minLength: 0)
            Text("课表 " + stamp(data.scheduleAt) + "  ·  考表 " + stamp(data.examsAt))
                .font(.caption2).foregroundStyle(.secondary).lineLimit(1)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: family == .systemLarge ? 6 : 4) {
            HStack {
                Label(family == .systemSmall ? "下一节课" : "成电校园", systemImage: "graduationcap.fill")
                Spacer(minLength: 0)
                if entry.sample { Text("示例") }
            }.font(.caption.bold()).foregroundStyle(tint)
            if let snapshot = entry.snapshot {
                content(snapshot).privacySensitive()
            } else {
                Spacer(minLength: 0)
                Text("详情已隐藏").font(.headline)
                Text("打开成电校园，在偏好中设置小组件").font(.caption).foregroundStyle(.secondary)
                Spacer(minLength: 0)
            }
        }
        .minimumScaleFactor(0.8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .containerBackground(for: .widget) {
            LinearGradient(colors: scheme == .dark ?
                [Color(red: 0.12, green: 0.12, blue: 0.24), Color(red: 0.08, green: 0.21, blue: 0.24)] :
                [Color(red: 0.94, green: 0.93, blue: 1), Color(red: 0.85, green: 0.97, blue: 0.94)],
                startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}

struct CampusWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: CampusSnapshot.kind, provider: CampusProvider()) { entry in
            CampusWidgetView(entry: entry)
        }
        .configurationDisplayName("成电校园")
        .description("查看下一节课、今日安排或校园概览。")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryInline, .accessoryCircular, .accessoryRectangular])
    }
}

private struct CampusWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: CampusEntry
    var body: some View {
        switch family {
        case .accessoryCircular, .accessoryInline, .accessoryRectangular:
            CampusLockCard(entry: entry)
                .widgetURL(entry.snapshot?.lockDestination(after: entry.date) ?? CampusSnapshot.agendaURL)
        default:
            CampusCard(entry: entry).widgetURL(CampusSnapshot.agendaURL)
        }
    }
}

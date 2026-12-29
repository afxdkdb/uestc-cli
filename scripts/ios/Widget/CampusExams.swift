import SwiftUI
import WidgetKit

struct CampusExamsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: CampusSnapshot.examKind, provider: CampusProvider()) { entry in
            CampusExamsCard(entry: entry).widgetURL(CampusSnapshot.examURL)
        }
        .configurationDisplayName("近期考试")
        .description("单独查看接下来的考试。轻触进入复习计划。")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
    }
}

private struct CampusExamsCard: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    let entry: CampusEntry

    private func time(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = CampusSnapshot.calendar.timeZone
        formatter.dateFormat = "M/d HH:mm"
        return formatter.string(from: date)
    }

    private var accent: Color {
        scheme == .dark ? Color(red: 0.82, green: 0.78, blue: 1) : Color(red: 0.31, green: 0.22, blue: 0.78)
    }

    @ViewBuilder private func list(_ snapshot: CampusSnapshot) -> some View {
        let limit = family == .systemLarge ? 5 : (family == .systemMedium ? 2 : 1)
        let exams = snapshot.futureExams(after: entry.date, limit: limit)
        if let first = exams.first {
            if family == .accessoryRectangular {
                // Lock-screen widgets never show names, rooms or seat numbers.
                Text(time(first.date)).font(.headline).monospacedDigit()
            } else if family == .systemSmall {
                Text(first.name ?? "考试").font(.headline).lineLimit(2)
                Text(time(first.date)).font(.subheadline.bold()).monospacedDigit().foregroundStyle(accent)
                Text(first.place ?? "").font(.caption).foregroundStyle(.secondary).lineLimit(1)
            } else {
                ForEach(Array(exams.enumerated()), id: \.offset) { _, item in
                    HStack(spacing: 10) {
                        Text(time(item.date)).monospacedDigit().foregroundStyle(accent)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.name ?? "考试").fontWeight(.semibold)
                            Text(item.place ?? "").foregroundStyle(.secondary)
                        }
                    }.font(.caption).lineLimit(1)
                }
            }
        } else {
            Text(snapshot.examsAt == 0 ? "考表未同步" : "暂无后续考试").font(.caption)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: family == .systemLarge ? 10 : 5) {
            HStack {
                Label("近期考试", systemImage: "calendar.badge.clock").font(.caption.bold())
                Spacer(minLength: 0)
                if entry.sample { Text("示例").font(.caption2) }
            }
            if let snapshot = entry.snapshot {
                list(snapshot).privacySensitive()
            } else {
                Text("详情已隐藏").font(.caption)
            }
            if family == .systemLarge {
                Spacer(minLength: 0)
                Text("北京时间 · 轻触查看复习计划").font(.caption2).foregroundStyle(.secondary)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .minimumScaleFactor(0.78)
        .containerBackground(for: .widget) {
            LinearGradient(colors: scheme == .dark ?
                [Color(red: 0.12, green: 0.12, blue: 0.24), Color(red: 0.16, green: 0.19, blue: 0.27)] :
                [Color(red: 0.94, green: 0.93, blue: 1), Color(red: 1, green: 0.97, blue: 0.88)],
                startPoint: .topLeading, endPoint: .bottomTrailing)
        }
    }
}

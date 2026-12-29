import ActivityKit
import SwiftUI
import WidgetKit

struct CountdownWidget: Widget {
    @ViewBuilder
    private func time(_ context: ActivityViewContext<CampusCountdown>) -> some View {
        let now = Date()
        if context.isStale || context.state.start <= now {
            Text("已到时间")
        } else {
            Text(timerInterval: now...context.state.start, countsDown: true)
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
        }
    }

    private func startLabel(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "zh_CN")
        formatter.timeZone = CampusSnapshot.calendar.timeZone
        formatter.dateFormat = "HH:mm"
        return "北京时间 " + formatter.string(from: date)
    }

    @ViewBuilder
    private func progress(_ context: ActivityViewContext<CampusCountdown>) -> some View {
        if !context.isStale && context.state.start > Date() {
            let end = context.state.start
            ProgressView(timerInterval: end.addingTimeInterval(-7200)...end, countsDown: false)
                .labelsHidden().tint(.mint)
                .accessibilityLabel("开始前两小时进度")
        }
    }

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CampusCountdown.self) { context in
            VStack(alignment: .leading, spacing: 9) {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Label("成电校园 · " + context.state.title, systemImage: context.state.icon)
                            .font(.headline)
                        Text(startLabel(context.state.start)).font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    time(context).font(.title3.bold()).frame(width: 104)
                }
                progress(context)
            }
            .padding().privacySensitive()
            .widgetURL(context.state.exam ? CampusSnapshot.examURL : CampusSnapshot.agendaURL)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.state.title, systemImage: context.state.icon)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    time(context).frame(width: 100)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 6) {
                        progress(context)
                        Text("成电校园 · " + startLabel(context.state.start)).font(.caption)
                    }
                }
            } compactLeading: {
                Image(systemName: context.state.icon)
            } compactTrailing: {
                time(context).frame(width: 60)
            } minimal: {
                Image(systemName: context.state.icon)
            }
            .widgetURL(context.state.exam ? CampusSnapshot.examURL : CampusSnapshot.agendaURL)
            .keylineTint(.mint)
        }
    }
}

struct CampusLockCard: View {
    @Environment(\.widgetFamily) private var family
    let entry: CampusEntry

    var body: some View {
        Group {
            if let next = entry.snapshot?.lockEvent(after: entry.date) {
                let start = CampusSnapshot.lockTime(next.date, relativeTo: entry.date)
                let icon = next.kind == .exam ? "checklist" : "book.fill"
                let title = next.kind == .exam ? "考试" : "上课"
                if family == .accessoryInline {
                    Text("\(Image(systemName: icon)) \(title) \(start)")
                } else if family == .accessoryCircular {
                    VStack(spacing: 1) {
                        Image(systemName: icon)
                        Text(start).font(.caption2).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                    }
                } else {
                    VStack(alignment: .leading) {
                        Label(title + " · " + start, systemImage: icon).font(.caption).lineLimit(1)
                        if next.date.timeIntervalSince(entry.date) <= 86400 {
                            Text(timerInterval: entry.date...next.date, countsDown: true)
                                .font(.headline).monospacedDigit().lineLimit(1)
                        } else {
                            Text(next.date, style: .relative).font(.headline).lineLimit(1)
                        }
                    }
                }
            } else {
                Label(entry.snapshot == nil ? "已隐藏" : "暂无安排", systemImage: "calendar").font(.caption)
            }
        }.privacySensitive().containerBackground(for: .widget) { Color.clear }
    }
}

@main
struct CampusWidgets: WidgetBundle {
    var body: some Widget {
        CampusWidget()
        CampusExamsWidget()
        CountdownWidget()
    }
}

import ActivityKit
import SwiftUI
import WidgetKit

struct CountdownWidget: Widget {
    @ViewBuilder
    private func time(_ context: ActivityViewContext<CampusCountdown>) -> some View {
        if context.isStale || context.state.start <= Date() {
            Text("已到时间")
        } else {
            Text(timerInterval: Date()...max(Date(), context.state.start), countsDown: true)
                .monospacedDigit().lineLimit(1).minimumScaleFactor(0.65)
        }
    }

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: CampusCountdown.self) { context in
            HStack {
                Label("成电校园 · " + context.state.title, systemImage: context.state.icon)
                    .font(.headline)
                Spacer()
                time(context).font(.title3.bold()).frame(width: 104)
            }.padding().privacySensitive()
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.state.title, systemImage: context.state.icon)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    time(context).frame(width: 100)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("成电校园").font(.caption)
                }
            } compactLeading: {
                Image(systemName: context.state.icon)
            } compactTrailing: {
                time(context).frame(width: 60)
            } minimal: {
                Image(systemName: context.state.icon)
            }.keylineTint(.mint)
        }
    }
}

struct CampusLockCard: View {
    @Environment(\.widgetFamily) private var family
    let entry: CampusEntry

    var body: some View {
        Group {
            if let next = entry.snapshot?.events.first(where: { $0.kind != .task && $0.date > entry.date }) {
                let icon = next.kind == .exam ? "checklist" : "book.fill"
                let title = next.kind == .exam ? "考试" : "上课"
                if family == .accessoryInline {
                    Text("\(Image(systemName: icon)) \(title) \(next.date, style: .time)")
                } else if family == .accessoryCircular {
                    VStack(spacing: 1) {
                        Image(systemName: icon)
                        Text(next.date, style: .time).font(.caption2).lineLimit(1).minimumScaleFactor(0.6)
                    }
                } else {
                    VStack(alignment: .leading) {
                        Label("成电校园 · " + title, systemImage: icon).font(.caption)
                        Text(next.date, style: .relative).font(.headline).lineLimit(1)
                    }
                }
            } else {
                Label("暂无安排", systemImage: "calendar").font(.caption)
            }
        }.privacySensitive().containerBackground(for: .widget) { Color.clear }
    }
}

@main
struct CampusWidgets: WidgetBundle {
    var body: some Widget {
        CampusWidget()
        CountdownWidget()
    }
}

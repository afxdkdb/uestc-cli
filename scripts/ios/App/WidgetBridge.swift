import ActivityKit
import UIKit
import Foundation
import WidgetKit

@objc(CampusWidgetBridge)
public final class CampusWidgetBridge: NSObject {
    @objc(applyPayload:)
    public static func apply(_ payload: String) -> Bool {
        if payload == "clear" {
            Task { @MainActor in await CampusActivities.update(nil) }
        }
        guard let url = CampusStore.url else { return payload == "clear" }
        if payload == "available" { return true }
        let files = FileManager.default
        do {
            if payload == "clear" {
                if files.fileExists(atPath: url.path) { try files.removeItem(at: url) }
            } else {
                guard let snapshot = CampusSnapshot.decode(Data(payload.utf8)) else { return false }
                let data = try JSONEncoder().encode(snapshot)
                try data.write(to: url, options: [.atomic, .completeFileProtection])
                var copy = url
                var values = URLResourceValues()
                values.isExcludedFromBackup = true
                try copy.setResourceValues(values)
                Task { @MainActor in await CampusActivities.update(snapshot) }
            }
            WidgetCenter.shared.reloadTimelines(ofKind: CampusSnapshot.kind)
            WidgetCenter.shared.reloadTimelines(ofKind: CampusSnapshot.examKind)
            return true
        } catch {
            Task { @MainActor in await CampusActivities.update(nil) }
            try? files.removeItem(at: url)
            WidgetCenter.shared.reloadTimelines(ofKind: CampusSnapshot.kind)
            WidgetCenter.shared.reloadTimelines(ofKind: CampusSnapshot.examKind)
            return false
        }
    }

    #if targetEnvironment(simulator)
    @objc public static func checkSharedContainer() -> Bool {
        guard let url = CampusStore.url, !FileManager.default.fileExists(atPath: url.path) else { return false }
        let fixture = #"{"widget":true,"events":[{"kind":"task","start":1900000000000,"name":"Private note"}],"scheduleAt":0,"examsAt":0,"power":"12.3","balance":""}"#
        guard apply(fixture) else { return false }
        let saved = CampusStore.read(at: Date())?.0
        let cleared = apply("clear") && !FileManager.default.fileExists(atPath: url.path)
        return cleared && saved?.power == "12.3" && saved?.events.first?.name == nil && !apply("{}")
    }
    #endif
}

// ActivityKit updates are driven by local foreground snapshots. No push token
// or remote service is involved. Retire an old countdown before replacing it.
@MainActor private enum CampusActivities {
    static var revision = 0

    static func update(_ snapshot: CampusSnapshot?) async {
        revision += 1
        let request = revision
        let event = snapshot?.countdown(after: Date())
        let active = Activity<CampusCountdown>.activities
        if let item = event, active.count == 1,
           active[0].content.state.start == item.date, active[0].content.state.exam == (item.kind == .exam) {
            return
        }
        for activity in active {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        guard request == revision, let item = event, item.date > Date(),
              UIApplication.shared.applicationState == .active,
              ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        let value = CampusCountdown.ContentState(exam: item.kind == .exam, start: item.date)
        let content = ActivityContent(state: value, staleDate: item.date)
        _ = try? Activity.request(attributes: CampusCountdown(), content: content, pushType: nil)
    }
}

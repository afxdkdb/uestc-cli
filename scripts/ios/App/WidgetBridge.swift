import Foundation
import WidgetKit

@objc(CampusWidgetBridge)
public final class CampusWidgetBridge: NSObject {
    @objc(applyPayload:)
    public static func apply(_ payload: String) -> Bool {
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
            }
            WidgetCenter.shared.reloadTimelines(ofKind: CampusSnapshot.kind)
            return true
        } catch {
            try? files.removeItem(at: url)
            WidgetCenter.shared.reloadTimelines(ofKind: CampusSnapshot.kind)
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

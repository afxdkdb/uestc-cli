import ActivityKit
import Foundation

// Only an event type and start time are ever visible on a lock screen.
struct CampusCountdown: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        let exam: Bool
        let start: Date
        var title: String { exam ? "考试" : "上课" }
        var icon: String { exam ? "checklist" : "book.fill" }
    }
}

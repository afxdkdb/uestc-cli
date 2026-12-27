import AppIntents
import Foundation

private func route(_ name: String) async {
    await MainActor.run {
        UserDefaults.standard.set(name, forKey: "campus.route")
        NotificationCenter.default.post(name: .init("CampusRoute"), object: nil)
    }
}

struct CampusAgendaIntent: AppIntent {
    static var title: LocalizedStringResource = "打开校园日程"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { await route("plan"); return .result() }
}

struct CampusExamIntent: AppIntent {
    static var title: LocalizedStringResource = "打开考试安排"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { await route("revision"); return .result() }
}

struct CampusRoomIntent: AppIntent {
    static var title: LocalizedStringResource = "查询自习室"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { await route("room"); return .result() }
}

struct CampusShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CampusAgendaIntent(), phrases: ["打开\(.applicationName)的日程"],
                    shortTitle: "校园日程", systemImageName: "calendar")
        AppShortcut(intent: CampusExamIntent(), phrases: ["打开\(.applicationName)的考试安排"],
                    shortTitle: "考试安排", systemImageName: "checklist")
        AppShortcut(intent: CampusRoomIntent(), phrases: ["用\(.applicationName)查自习室"],
                    shortTitle: "自习室查询", systemImageName: "book")
    }
}

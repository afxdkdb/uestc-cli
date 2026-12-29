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

struct CampusStudyIntent: AppIntent {
    static var title: LocalizedStringResource = "打开课程知识库"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { await route("knowledge"); return .result() }
}

struct CampusDegreeIntent: AppIntent {
    static var title: LocalizedStringResource = "打开学业规划中心"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { await route("degree"); return .result() }
}

struct CampusTasksIntent: AppIntent {
    static var title: LocalizedStringResource = "打开待办中心"
    static var openAppWhenRun = true
    func perform() async throws -> some IntentResult { await route("todos"); return .result() }
}

struct CampusTimesIntent: AppIntent {
    static var title: LocalizedStringResource = "查询下一节课和考试时间"
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let now = Date()
        let message: String
        if UserDefaults.standard.bool(forKey: "campus.lock") {
            message = "已开启应用锁，请在成电校园内查看。"
        } else if let (snapshot, _) = CampusStore.read(at: now) {
            message = snapshot.timeSummary(after: now)
        } else {
            message = "没有有效的本机快照，请确认已允许小组件详情并刷新日程。"
        }
        return .result(value: message, dialog: "\(message)")
    }
}

struct CampusBriefIntent: AppIntent {
    static var title: LocalizedStringResource = "查询今日校园简报"
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresAuthentication }

    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let now = Date()
        let message: String
        if UserDefaults.standard.bool(forKey: "campus.lock") {
            message = "已开启应用锁，请在成电校园内查看。"
        } else if let (snapshot, _) = CampusStore.read(at: now) {
            message = snapshot.daySummary(after: now)
        } else {
            message = "没有有效的本机快照，请确认已允许小组件详情并刷新日程。"
        }
        return .result(value: message, dialog: "\(message)")
    }
}

struct CampusShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CampusAgendaIntent(), phrases: ["打开\(.applicationName)的日程"],
                    shortTitle: "校园日程", systemImageName: "calendar")
        AppShortcut(intent: CampusExamIntent(), phrases: ["打开\(.applicationName)的考试安排"],
                    shortTitle: "考试安排", systemImageName: "checklist")
        AppShortcut(intent: CampusRoomIntent(), phrases: ["用\(.applicationName)查自习室"],
                    shortTitle: "自习室查询", systemImageName: "book")
        AppShortcut(intent: CampusStudyIntent(), phrases: ["打开\(.applicationName)的课程知识库"],
                    shortTitle: "课程知识库", systemImageName: "books.vertical")
        AppShortcut(intent: CampusDegreeIntent(), phrases: ["打开\(.applicationName)的学业规划"],
                    shortTitle: "学业规划", systemImageName: "graduationcap")
        AppShortcut(intent: CampusTasksIntent(), phrases: ["打开\(.applicationName)的待办中心"],
                    shortTitle: "待办中心", systemImageName: "checkmark.circle")
        AppShortcut(intent: CampusBriefIntent(), phrases: ["用\(.applicationName)查今日校园简报"],
                    shortTitle: "今日校园简报", systemImageName: "calendar.day.timeline.left")
        AppShortcut(intent: CampusTimesIntent(), phrases: ["用\(.applicationName)查上课和考试时间"],
                    shortTitle: "查询时间", systemImageName: "clock")
    }
}

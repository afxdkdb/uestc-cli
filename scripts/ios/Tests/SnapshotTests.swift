import Foundation

@main enum SnapshotTests {
    static func main() throws {
        let json = """
        {"widget":true,"scheduleAt":123,"examsAt":456,"balance":"22.00","power":"36.1","account":"secret","events":[
          {"start":1893513600000,"kind":"exam","name":"考试","place":"教室 座位 20"},
          {"start":1893492000000,"kind":"class","name":"课程","teacher":"secret"},
          {"start":1893492000000,"kind":"task","name":"secret","place":"secret"},
          {"start":1893492000000,"kind":"class","name":"课程二"}
        ]}
        """
        let snapshot = CampusSnapshot.decode(Data(json.utf8))!
        let exported = String(decoding: try JSONEncoder().encode(snapshot), as: UTF8.self)
        precondition(!exported.contains("secret") && !exported.contains("座位"))
        let now = Date(timeIntervalSince1970: 1893491000)
        precondition(snapshot.next(.class, after: now)?.name == "课程")
        precondition(snapshot.next(.class, after: Date(timeIntervalSince1970: 1893492000)) == nil)
        precondition(snapshot.today(.task, on: now).count == 1)
        precondition(snapshot.countdown(after: now) == nil)
        var active = snapshot
        active.live = true
        precondition(active.countdown(after: now)?.kind == .class)
        precondition(active.countdown(after: now.addingTimeInterval(-8000)) == nil)
        precondition(active.countdown(after: now.addingTimeInterval(1000)) == nil)
        precondition(snapshot.futureExams(after: now, limit: 4).count == 1)
        precondition(snapshot.futureExams(after: now, limit: 0).isEmpty)
        precondition(snapshot.futureExams(after: Date(timeIntervalSince1970: 1893513600), limit: 5).isEmpty)
        let summary = snapshot.timeSummary(after: now)
        precondition(summary.contains("上课") && summary.contains("考试") && summary.contains("北京时间"))
        precondition(!summary.contains("课程") && !summary.contains("教室") && !summary.contains("22.00"))
        precondition(CampusSnapshot.agendaURL?.absoluteString == "uestc-campus://agenda")
        precondition(CampusSnapshot.examURL?.absoluteString == "uestc-campus://exams")
        let midnight = CampusSnapshot.calendar.startOfDay(for: now).addingTimeInterval(86400)
        precondition(snapshot.today(.task, on: midnight).isEmpty)
        let daily = snapshot.daySummary(after: now)
        precondition(daily.contains("2 节课") && daily.contains("0 场考试") && daily.contains("1 项待办"))
        precondition(!daily.contains("课程") && !daily.contains("教室") && !daily.contains("secret"))
        precondition(snapshot.daySummary(after: midnight).contains("0 项待办"))
        precondition(snapshot.lockDestination(after: now) == CampusSnapshot.agendaURL)
        precondition(snapshot.lockDestination(after: now.addingTimeInterval(1000)) == CampusSnapshot.examURL)
        precondition(CampusSnapshot.lockTime(midnight, relativeTo: now).contains("/"))
        precondition(CampusSnapshot.lockTime(midnight, relativeTo: midnight) == "00:00")
        let expiry = now.addingTimeInterval(2000)
        precondition(snapshot.changes(after: now, until: expiry) == [now, Date(timeIntervalSince1970: 1893492000), expiry])
        precondition(snapshot.changes(after: now, until: midnight.addingTimeInterval(60)).last == midnight)
        precondition(CampusSnapshot.decode(Data(json.replacingOccurrences(of:"true", with:"false").utf8)) == nil)
        precondition(CampusSnapshot.decode(Data(json.replacingOccurrences(of:"22.00", with:"nan").utf8)) == nil)
        precondition(CampusSnapshot.decode(Data(repeating: 32, count: 65537)) == nil)
        print("Widget privacy, timeline and expiry checks passed")
    }
}

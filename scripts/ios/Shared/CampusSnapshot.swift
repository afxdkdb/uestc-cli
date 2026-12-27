import Foundation

/// The widget never opens the account directory. Only these fields survive decoding.
struct CampusSnapshot: Codable, Equatable {
    struct Item: Codable, Equatable {
        enum Kind: String, Codable { case `class`, exam, task }
        let start: Int64
        let kind: Kind
        var name: String?
        var place: String?
        var date: Date { Date(timeIntervalSince1970: Double(start) / 1000) }
    }

    let widget: Bool
    var events: [Item]
    let scheduleAt: Int64
    let examsAt: Int64
    let power: String
    let balance: String
    var live: Bool? = nil

    func countdown(after now: Date) -> Item? {
        guard live == true else { return nil }
        return events.first { $0.kind != .task && $0.date > now && $0.date.timeIntervalSince(now) <= 7200 }
    }

    static let kind = "CampusAgenda"
    static let file = "campus-widget-v1.json"
    static let lifetime: TimeInterval = 7 * 86400
    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 8 * 3600)!
        return calendar
    }

    static func decode(_ data: Data) -> CampusSnapshot? {
        guard data.count <= 65536,
              var value = try? JSONDecoder().decode(Self.self, from: data), value.widget,
              value.events.count <= 102, value.scheduleAt >= 0, value.examsAt >= 0,
              [value.power, value.balance].allSatisfy({ amount in
                  amount.isEmpty || (amount.count <= 16 && Double(amount)?.isFinite == true)
              }) else { return nil }
        for i in value.events.indices {
            let item = value.events[i]
            guard (0...4102444800000).contains(item.start) else { return nil }
            if item.kind == .task {
                value.events[i].name = nil
                value.events[i].place = nil
            } else {
                value.events[i].name = String((item.name ?? "").prefix(40))
                value.events[i].place = String((item.place ?? "").components(separatedBy: "座位")[0].prefix(32))
            }
        }
        value.events.sort { $0.start < $1.start }
        return value
    }

    func today(_ kind: Item.Kind, on date: Date) -> [Item] {
        let calendar = Self.calendar
        return events.filter { $0.kind == kind && calendar.isDate($0.date, inSameDayAs: date) }
    }

    func next(_ kind: Item.Kind, after date: Date) -> Item? {
        events.first { $0.kind == kind && $0.date > date }
    }

    // Precompute upcoming changes, including the Beijing day boundary, offline.
    func changes(after now: Date, until expiry: Date) -> [Date] {
        let midnight = Self.calendar.startOfDay(for: now).addingTimeInterval(86400)
        let horizon = min(midnight, expiry)
        let starts = events.filter { $0.kind != .task && $0.date > now && $0.date < horizon }.map(\.date)
        return [now] + Set(starts).sorted() + [horizon]
    }
}

#if os(iOS)
enum CampusStore {
    static var url: URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "CampusAppGroup") as? String,
              group.hasPrefix("group."),
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
        else { return nil }
        return container.appendingPathComponent(CampusSnapshot.file)
    }

    static func read(at now: Date) -> (CampusSnapshot, Date)? {
        guard let url = url,
              let modified = try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
              now < modified.addingTimeInterval(CampusSnapshot.lifetime),
              let data = try? Data(contentsOf: url),
              let snapshot = CampusSnapshot.decode(data) else { return nil }
        return (snapshot, modified.addingTimeInterval(CampusSnapshot.lifetime))
    }
}
#endif

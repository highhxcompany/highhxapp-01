// Separate Network Extension target. Installation and authorization require Apple provisioning.
import NetworkExtension
import Network
import Security

@objc(HighhNetworkFilter)
final class HighhNetworkFilter: NEFilterDataProvider {
    override func startFilter(completionHandler: @escaping (Error?) -> Void) {
        guard let configuration = filterConfiguration.vendorConfiguration,
              configuration["profile"] is String,
              let rules = configuration["rules"] as? [[String: Any]],
              (1...250).contains(rules.count) else {
            completionHandler(NSError(domain: "com.highhx.app.filter", code: 1,
                userInfo: [NSLocalizedDescriptionKey: "No valid socket policy was supplied."]))
            return
        }
        apply(NEFilterSettings(rules: [], defaultAction: .filterData), completionHandler: completionHandler)
    }

    private func identity(_ flow:NEFilterFlow)->String? {
        var code:SecCode?,binary:SecStaticCode?,details:CFDictionary?
        guard let token=flow.sourceAppAuditToken,
              SecCodeCopyGuestWithAttributes(nil,[kSecGuestAttributeAudit:token] as CFDictionary,[],&code)==errSecSuccess,
              let code,SecCodeCopyStaticCode(code,[],&binary)==errSecSuccess,
              let binary,SecCodeCopySigningInformation(binary,[],&details)==errSecSuccess else {return nil}
        return (details as NSDictionary?)?[kSecCodeInfoIdentifier] as? String
    }
    private func peer(_ socket:NEFilterSocketFlow)->String {
        if #available(macOS 15.0,*) {
            guard case let .hostPort(host,_) = socket.remoteFlowEndpoint else {return ""}
            switch host {
            case .ipv4(let address): return address.debugDescription
            case .ipv6(let address): return address.debugDescription.components(separatedBy:"%")[0]
            case .name(let name,_): return name
            @unknown default: return ""
            }
        }
        return (socket.remoteEndpoint as? NWHostEndpoint)?.hostname.components(separatedBy:"%")[0] ?? ""
    }

    // Some sockets have no endpoint until the first data callback. Only use
    // the updated socket metadata. Never read, retain or forward payload bytes.
    private func decide(_ flow:NEFilterFlow,canDefer:Bool)->SocketPolicy? {
        guard let config=filterConfiguration.vendorConfiguration,
              let profile=config["profile"] as? String,
              let rules=config["rules"] as? [[String:Any]],
              let socket=flow as? NEFilterSocketFlow else {return .allow}
        let address=peer(socket)
        if canDefer && address.isEmpty && rules.contains(where:{!($0["domain"] as? String ?? "").isEmpty}) {
            return nil
        }
        let host=socket.remoteHostname ?? address
        let application=rules.contains { (($0["app"] as? String) ?? "") != "" } ? identity(flow) : nil
        return SocketPolicy.decide(rules,profile:profile,appID:application,host:host,address:address,
                                   now:Date().timeIntervalSince1970*1000)
    }

    override func handleNewFlow(_ flow:NEFilterFlow)->NEFilterNewFlowVerdict {
        guard let policy=decide(flow,canDefer:true) else {
            return .filterDataVerdict(withFilterInbound:true,peekInboundBytes:1,filterOutbound:true,peekOutboundBytes:1)
        }
        return policy == .deny ? .drop() : .allow()
    }

    override func handleInboundData(from flow:NEFilterFlow,readBytesStartOffset offset:Int,readBytes:Data)->NEFilterDataVerdict {
        return decide(flow,canDefer:false) == .deny ? .drop() : .allow()
    }

    override func handleOutboundData(from flow:NEFilterFlow,readBytesStartOffset offset:Int,readBytes:Data)->NEFilterDataVerdict {
        return decide(flow,canDefer:false) == .deny ? .drop() : .allow()
    }

}

enum SocketPolicy {
    case allow, deny
    static func decide(_ rules:[[String:Any]],profile:String,appID:String?,host:String,address:String,now:Double)->SocketPolicy {
        let hostname=host.lowercased().trimmingCharacters(in:CharacterSet(charactersIn:"."))
        for rule in rules {
            guard rule["profile"] as? String == profile,
                  let app=rule["app"] as? String,let raw=rule["domain"] as? String,
                  let deadline=rule["expiry"] as? NSNumber,
                  deadline.doubleValue==0 || deadline.doubleValue>now,
                  app.isEmpty || app==appID else {continue}
            let target=raw.lowercased().trimmingCharacters(in:CharacterSet(charactersIn:"."))
            guard !target.isEmpty || (!app.isEmpty && raw.isEmpty) else {continue}
            let isIP=IPv4Address(target) != nil || IPv6Address(target) != nil
            if isIP {
                guard let peer=IPv4Address(address)?.rawValue ?? IPv6Address(address)?.rawValue,
                      peer == (IPv4Address(target)?.rawValue ?? IPv6Address(target)?.rawValue) else {continue}
            } else if !target.isEmpty && hostname != target && !hostname.hasSuffix("."+target) {continue}
            if rule["action"] as? String == "Deny" {return .deny}
            if rule["action"] as? String == "Allow" {return .allow}
        }
        return .allow
    }
}

#if !POLICY_CHECK

@main
struct FilterService {
    static func main() {
        autoreleasepool { NEProvider.startSystemExtensionMode() }
        dispatchMain()
    }
}

#endif

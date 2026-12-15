import Foundation

@main
struct SocketPolicyCheck {
    static func main() {
        let deny:[String:Any]=["action":"Deny","profile":"Work","app":"org.example.Editor","domain":"example.org","expiry":0]
        var temporary=deny
        temporary["action"]="Allow"
        temporary["expiry"]=1000
        func decide(_ rules:[[String:Any]],_ now:Double,_ host:String="docs.example.org.",_ ip:String="192.0.2.1",_ app:String?="org.example.Editor",_ profile:String="Work")->SocketPolicy {
            SocketPolicy.decide(rules,profile:profile,appID:app,host:host,address:ip,now:now)
        }
        precondition(decide([temporary,deny],999) == .allow)
        precondition(decide([temporary,deny],1000) == .deny)
        precondition(decide([deny],1000,"unrelatedexample.org") == .allow)
        precondition(decide([deny],1000,"example.org","192.0.2.1",nil) == .allow)
        precondition(decide([deny],1000,"example.org","192.0.2.1","org.example.Editor","Home") == .allow)
        var ip=deny
        ip["domain"]="2001:db8::2"
        precondition(decide([ip],1000,"","2001:db8:0:0:0:0:0:2") == .deny)
        ip["domain"]="192.0.2.1"
        precondition(decide([ip],1000,"node.192.0.2.1","192.0.2.5") == .allow)
        precondition(decide([ip],1000) == .deny)
        print("8 policy assertions passed")
    }
}

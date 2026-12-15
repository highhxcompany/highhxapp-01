import SwiftUI
import VisionKit
import PencilKit
import LocalAuthentication
import AVFoundation
import Security
import UserNotifications
import WebKit
import UniformTypeIdentifiers

struct Entry: Identifiable,Codable,Hashable {
    var id=UUID()
    var section:String
    var title=""
    var body=""
    var project=""
    var done=false
    var due=Date()
    var path:String?
    var revision:String?
    var pending=true
}

@MainActor final class Library: ObservableObject {
    @Published private(set) var rows=[Entry]()
    @Published var message=""
    @Published var syncing=false
    var readable=false
    let file=URL.documentsDirectory.appending(path:"Workspace.json")
    init(){
        do{
            if FileManager.default.fileExists(atPath:file.path) {rows=try JSONDecoder().decode([Entry].self,from:Data(contentsOf:file))}
            readable=true
        }catch{message="Workspace could not be decoded. Original kept read-only."}
    }
    func save(_ entry:Entry)throws{
        guard readable else {throw CocoaError(.fileReadCorruptFile)}
        var next=rows
        if let i=next.firstIndex(where:{$0.id==entry.id}) {next[i]=entry}else{next.insert(entry,at:0)}
        try JSONEncoder().encode(next).write(to:file,options:[.atomic,.completeFileProtection])
        rows=next
    }
    func sync(origin:String)async{
        guard !syncing else{return}
        syncing=true
        defer{syncing=false}
        do{
            let remote=try MobileServer(origin:origin)
            let listing=try await remote.request(["action":"list"])
            for var item in rows.filter({$0.section=="Notes" && $0.pending}).prefix(25){
                let snapshot=item
                if item.path==nil {
                    let created=try await remote.request(["action":"new","title":item.title,"key":item.id.uuidString.lowercased().replacingOccurrences(of:"-",with:"")])
                    item.path=created.path
                    item.revision=created.content?.trimmingCharacters(in:.whitespacesAndNewlines)==item.title ? created.revision : ""
                }
                guard let path=item.path,let revision=item.revision else{throw URLError(.badServerResponse)}
                let result=try await remote.request(["action":"save","path":path,"revision":revision,"content":item.body])
                guard rows.first(where:{$0.id==item.id})==snapshot else{continue}
                if result.conflict==true {
                    item.section="Documents";item.title="Local conflict · "+item.title;item.path=nil;item.revision=nil
                }else{item.revision=result.revision;item.pending=false}
                try save(item)
            }
            for file in (listing.notes ?? []).prefix(50) {
                let result=try await remote.request(["action":"read","path":file.path])
                var item=rows.first(where:{$0.path==file.path}) ?? Entry(section:"Notes",title:file.title,pending:false)
                guard !item.pending,let text=result.content,let rev=result.revision,item.revision != rev else{continue}
                item.body=text;item.path=file.path;item.revision=rev
                try save(item)
            }
            message="Synced recent notes. Conflicting local copies are preserved in Documents."
        }catch{message=error.localizedDescription}
    }
}

final class MobileServer:NSObject,URLSessionTaskDelegate,@unchecked Sendable {
    struct Response:Decodable{
        struct Item:Decodable{let title,path:String}
        let path,revision,content:String?
        let notes:[Item]?
        let conflict:Bool?
    }
    static let query=[kSecClass:kSecClassGenericPassword,kSecAttrService:"com.highhx.app.mobile" as CFString,kSecAttrAccount:"workspace" as CFString] as [CFString:Any]
    static func configure(_ origin:String,_ token:String)throws{
        guard let parts=URLComponents(string:origin),parts.scheme=="https",parts.host != nil,parts.user==nil,parts.password==nil,
              parts.path.isEmpty,parts.fragment==nil,parts.query==nil,token.count>=32,token.count<=500,
              token.allSatisfy({$0.isASCII && !$0.isWhitespace}),
              UserDefaults.standard.string(forKey:"origin").map({$0==origin}) ?? true else{throw URLError(.badURL)}
        let changes=[kSecValueData:Data(token.utf8),kSecAttrAccessible:kSecAttrAccessibleWhenUnlockedThisDeviceOnly] as [CFString:Any]
        var code=SecItemUpdate(query as CFDictionary,changes as CFDictionary)
        if code==errSecItemNotFound{code=SecItemAdd(query.merging(changes){_,v in v} as CFDictionary,nil)}
        guard code==errSecSuccess else{throw URLError(.userAuthenticationRequired)}
        UserDefaults.standard.set(origin,forKey:"origin")
    }
    let origin:String
    let token:String
    init(origin:String)throws{
        var search=Self.query;search[kSecReturnData]=true
        var value:CFTypeRef?
        guard origin.hasPrefix("https://"),origin==UserDefaults.standard.string(forKey:"origin"),
              SecItemCopyMatching(search as CFDictionary,&value)==errSecSuccess,let bytes=value as? Data else{throw URLError(.userAuthenticationRequired)}
        self.origin=origin;token=String(decoding:bytes,as:UTF8.self)
    }
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping(URLRequest?)->Void){completionHandler(nil)}
    func request(_ data:[String:String]) async throws -> Response{
        guard let url=URL(string:origin+"/mobile-api") else{throw URLError(.badURL)}
        var req=URLRequest(url:url,timeoutInterval:20);req.httpMethod="POST"
        req.allHTTPHeaderFields=["Authorization":"Bearer "+token,"Content-Type":"application/json","Origin":origin,"X-HIGHHX-Mobile":"1"]
        req.httpBody=try JSONEncoder().encode(data)
        let session=URLSession(configuration:.ephemeral)
        defer{session.finishTasksAndInvalidate()}
        let (body,response)=try await session.data(for:req,delegate:self)
        guard (response as? HTTPURLResponse)?.statusCode==200 else{throw URLError(.badServerResponse)}
        return try JSONDecoder().decode(Response.self,from:body)
    }
}

struct Editor:View{
    @EnvironmentObject var library:Library
    @Environment(\.dismiss) var dismiss
    @State var item:Entry
    @State private var error=""
    var body:some View{
        Form{
            TextField("Title",text:$item.title)
            TextField("Project or collection",text:$item.project)
            if item.section=="Tasks"{Toggle("Completed",isOn:$item.done);DatePicker("Due",selection:$item.due)}
            TextEditor(text:$item.body).frame(minHeight:260)
            ShareLink(item:item.body)
            Button("Copy"){UIPasteboard.general.string=item.body}
            Button("Save"){
                guard !item.title.trimmingCharacters(in:.whitespaces).isEmpty else{error="Enter a title";return}
                do{item.pending=true;try library.save(item);dismiss()}catch{self.error=error.localizedDescription}
            }
            Text(error)
        }.navigationTitle(item.section)
    }
}

struct CapturePage:UIViewControllerRepresentable {
    let receive:(Data?)->Void
    final class Handler:NSObject,VNDocumentCameraViewControllerDelegate{
        let receive:(Data?)->Void
        init(_ receive:@escaping(Data?)->Void){self.receive=receive}
        func documentCameraViewControllerDidCancel(_ controller:VNDocumentCameraViewController){receive(nil)}
        func documentCameraViewController(_ controller:VNDocumentCameraViewController,didFailWithError error:Error){receive(nil)}
        func documentCameraViewController(_ controller:VNDocumentCameraViewController,didFinishWith scan:VNDocumentCameraScan){
            let page=CGRect(x:0,y:0,width:612,height:792)
            receive(UIGraphicsPDFRenderer(bounds:page).pdfData{ctx in
                for i in 0..<scan.pageCount{
                    ctx.beginPage()
                    let img=scan.imageOfPage(at:i),scale=min(612/img.size.width,792/img.size.height)
                    img.draw(in:CGRect(origin:.zero,size:CGSize(width:img.size.width*scale,height:img.size.height*scale)))
                }
            })
        }
    }
    func makeCoordinator()->Handler{Handler(receive)}
    func makeUIViewController(context:Context)->VNDocumentCameraViewController{
        let camera=VNDocumentCameraViewController();camera.delegate=context.coordinator;return camera
    }
    func updateUIViewController(_ view:VNDocumentCameraViewController,context:Context){}
}
struct Sketch:UIViewRepresentable {
    let canvas:PKCanvasView
    func makeUIView(context:Context)->PKCanvasView{
        canvas.drawingPolicy = .anyInput;canvas.tool=PKInkingTool(.pen,color:.label,width:4);return canvas
    }
    func updateUIView(_ view:PKCanvasView,context:Context){}
}
struct Calculator:UIViewRepresentable {
    func makeUIView(context:Context)->WKWebView{
        let web=WKWebView()
        if let url=Bundle.main.url(forResource:"calculator",withExtension:"html"){web.loadFileURL(url,allowingReadAccessTo:url)}
        return web
    }
    func updateUIView(_ web:WKWebView,context:Context){}
}
struct ToolsView:View{
    @EnvironmentObject var library:Library
    @State private var recorder:AVAudioRecorder?
    @State private var scanning=false
    @State private var canvas=PKCanvasView()
    @State private var image:UIImage?
    @State private var importing=false
    @State private var files=[URL]()
    func list(){files=((try? FileManager.default.contentsOfDirectory(at:URL.documentsDirectory,includingPropertiesForKeys:nil)) ?? []).filter{$0.lastPathComponent != "Workspace.json"}}
    func save(_ data:Data?,_ ext:String){
        guard let data else{return}
        do{try data.write(to:URL.documentsDirectory.appending(path:UUID().uuidString+"."+ext),options:.completeFileProtection);list()}
        catch{library.message=error.localizedDescription}
    }
    func stop(){
        recorder?.stop();recorder=nil
        try? AVAudioSession.sharedInstance().setActive(false);list()
    }
    var body:some View{
        List{
            if VNDocumentCameraViewController.isSupported{Button("Scan to PDF"){scanning=true}}
            Button(recorder==nil ? "Record audio":"● Stop recording"){
                if recorder != nil{stop();return}
                Task{
                    guard await AVAudioApplication.requestRecordPermission() else{library.message="Allow microphone access in Settings.";return}
                    do{
                        let session=AVAudioSession.sharedInstance()
                        try session.setCategory(.record);try session.setActive(true)
                        let rec=try AVAudioRecorder(url:URL.documentsDirectory.appending(path:UUID().uuidString+".m4a"),
                            settings:[AVFormatIDKey:kAudioFormatMPEG4AAC,AVSampleRateKey:44100,AVNumberOfChannelsKey:1])
                        if rec.record(){recorder=rec}else{stop();library.message="Recording unavailable."}
                    }catch{library.message=error.localizedDescription}
                }
            }
            Button("Import image"){importing=true}
            if let image {
                Image(uiImage:image).resizable().scaledToFit()
                Button("Rotate and save PNG"){
                    let size=CGSize(width:image.size.height,height:image.size.width)
                    let rotated=UIGraphicsImageRenderer(size:size).image {ctx in
                        ctx.cgContext.translateBy(x:size.width,y:0);ctx.cgContext.rotate(by:.pi/2);image.draw(at:.zero)
                    }
                    self.image=rotated;save(rotated.pngData(),"png")
                }
            }
            Sketch(canvas:canvas).frame(height:280)
            Button("Export drawing"){save(canvas.drawing.image(from:canvas.bounds,scale:2).pngData(),"png")}
            ForEach(files,id:\.self){url in ShareLink(item:url){Text(url.lastPathComponent)}}
        }.onAppear{list()}.onDisappear{stop()}
        .sheet(isPresented:$scanning){CapturePage{data in scanning=false;save(data,"pdf")}}
        .fileImporter(isPresented:$importing,allowedContentTypes:[.image]){result in
            do{
                let url=try result.get();guard url.startAccessingSecurityScopedResource() else{throw CocoaError(.fileReadNoPermission)}
                defer{url.stopAccessingSecurityScopedResource()}
                guard (try url.resourceValues(forKeys:[.fileSizeKey]).fileSize ?? Int.max)<16000000 else{throw CocoaError(.fileReadTooLarge)}
                image=UIImage(contentsOfFile:url.path)
            }catch{library.message=error.localizedDescription}
        }
    }
}

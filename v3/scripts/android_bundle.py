"""Build a direct-channel QA bundle with locally cached Android tooling."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from subprocess import run
import os,re

def main():
    sdk=Path(os.environ.get('ANDROID_HOME',Path.home()/'Library/Android/sdk'))
    cache=Path.home()/'.gradle/caches/modules-2/files-2.1'
    out=Path('build/android')
    target=out/'HIGHHXAPP-direct-unsigned.aab'
    cp=os.environ.get('BUNDLETOOL_JAR')
    if not cp:
        names='bundletool protobuf-java guava dagger javax.inject apksig aapt2-proto gson error_prone_annotations auto-value-annotations jopt-simple failureaccess protobuf-java-util commons-compress commons-io commons-lang3 jsr305 jose4j slf4j-api jaxb-api'.split()
        jars=[max(cache.glob('*/'+name+'/*/*/*.jar'),key=lambda p:tuple(map(int,re.findall(r'\d+',p.parents[1].name))),default=None) for name in names]
        cp=os.pathsep.join(str(j) for j in jars if j)
    with TemporaryDirectory(dir=out) as temp:
        path=Path(temp)
        run([sdk/'build-tools/36.0.0/aapt2','convert','--output-format','proto','-o',path/'proto.apk',out/'HIGHHXAPP-direct-unsigned.apk'],check=True)
        with ZipFile(path/'proto.apk') as src,ZipFile(path/'base.zip','w') as dest:
            for name in src.namelist():
                entry={'AndroidManifest.xml':'manifest/AndroidManifest.xml','classes.dex':'dex/classes.dex'}.get(name,name)
                dest.writestr(entry,src.read(name))
        cmd=['java','-cp',cp,'com.android.tools.build.bundletool.BundleToolMain']
        run(cmd+['build-bundle','--modules='+str(path/'base.zip'),'--output='+str(path/'package.aab')],check=True)
        run(cmd+['validate','--bundle='+str(path/'package.aab')],check=True)
        (path/'package.aab').replace(target)
if __name__=='__main__':main()

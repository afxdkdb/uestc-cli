import hashlib
import io
import pathlib
import random
import sys
import tempfile

sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'scripts'))
from campus_delta import build, blockmap

with tempfile.TemporaryDirectory() as tmp:
    base=pathlib.Path(tmp)/'old.exe'
    part=pathlib.Path(tmp)/'part'
    source=random.Random(100).randbytes(4*1024*1024)
    base.write_bytes(source)
    payload=b'new'+source[5:]+b'112'
    url='https://example.invalid/installer.exe'
    digest=hashlib.sha256(payload).hexdigest()
    raw=blockmap(payload)
    received=[]
    def get(request,timeout):
        first,last=map(int,request.get_header('Range').split('=')[1].split('-'))
        received.append(last-first+1)
        body=io.BytesIO(payload[first:last+1])
        body.status=206
        body.geturl=lambda:url
        body.headers={'Content-Range':f'bytes {first}-{last}/{len(payload)}'}
        return body
    assert build(base,raw,url,digest,part,lambda *_:None,None,get)
    assert part.read_bytes()==payload and sum(received)<len(payload)//2
    part.unlink()
    assert not build(base,raw,url,'0'*64,part,lambda *_:None,None,get)
    assert base.read_bytes()==source
print('Windows block reconstruction verified')

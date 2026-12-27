"""Optional Windows block reuse. Always verify the final installer independently."""
import hashlib
import json
import re
from pathlib import Path
from time import monotonic
from urllib.request import Request, urlopen

LIMIT = 128 * 1024 * 1024


def blocks(data):
    """Use sparse, content-dependent boundaries so shifts in a bundle realign."""
    start = 0
    while start < len(data):
        cap = min(len(data), start + 512 * 1024)
        hit = data.find(b'\x98\x56', start + 32 * 1024, cap)
        end = hit + 2 if hit >= 0 else cap
        yield start, end - start, hashlib.sha256(data[start:end]).hexdigest()
        start = end


def blockmap(data):
    if not 0 < len(data) <= LIMIT:
        raise ValueError('size')
    return json.dumps({'size':len(data), 'blocks':[[n,h] for _,n,h in blocks(data)]},
                      separators=(',', ':')).encode('ascii')


def build(base, raw, url, digest, part, progress, cancel, get=urlopen):
    """Fill a new file only. The running copy is never overwritten."""
    if len(raw)>512*1024 or not 0<base.stat().st_size<=LIMIT:
        return False
    info = json.loads(raw)
    size = info['size']
    if not isinstance(size,int) or not 0 < size <= LIMIT or len(info['blocks'])>4096:
        return False
    old = base.read_bytes()
    offsets = {(n,h):pos for pos,n,h in blocks(old)}
    spans = []
    cursor = reused = 0
    for n,h in info['blocks']:
        if not isinstance(n,int) or not 0<n<=524288 or not re.fullmatch('[0-9a-f]{64}',h):
            return False
        offset = offsets.get((n,h))
        if offset is None:
            if spans and spans[-1][2] is None:
                spans[-1][1] += n
            else:
                spans.append([cursor,n,None])
        else:
            spans.append([cursor,n,offset])
            reused += n
        cursor += n
    total = size-reused
    if cursor!=size or reused<size*.25 or sum(p is None for _,_,p in spans)>12:
        return False
    start = monotonic()
    received = 0
    check = hashlib.sha256()
    with part.open('xb') as out:
        for pos,n,offset in spans:
            if cancel and cancel.is_set():
                raise InterruptedError('download cancelled')
            if offset is not None:
                chunk = old[offset:offset+n]
                out.write(chunk)
                check.update(chunk)
                continue
            bounds = f'{pos}-{pos+n-1}'
            request = Request(url, headers={'Range':'bytes='+bounds, 'User-Agent':'uestc-cli-desktop'})
            with get(request,timeout=20) as response:
                if (not response.geturl().startswith('https://') or response.status!=206 or
                        response.headers.get('Content-Range')!=f'bytes {bounds}/{size}'):
                    return False
                while n:
                    if cancel and cancel.is_set():
                        raise InterruptedError('download cancelled')
                    chunk = response.read(min(n,128*1024))
                    if not chunk:
                        return False
                    n-=len(chunk)
                    received+=len(chunk)
                    check.update(chunk)
                    out.write(chunk)
                    progress(received,total,received/max(.01,monotonic()-start))
    return check.hexdigest()==digest


if __name__=='__main__':
    import sys
    source=Path(sys.argv[1])
    source.with_suffix('.exe.blockmap').write_bytes(blockmap(source.read_bytes()))

"""Add one managed include to an unambiguous active HTTPS vhost."""
import os
import re
import sys
import subprocess
from pathlib import Path

INCLUDE = "include /etc/resume-ark/location.conf;"

def candidate(text, domain):
    # Preserve source offsets while ignoring comments and braces in quoted values.
    def mask(m):
        word=m[0]
        return " "*len(word) if word.startswith("#") else word.replace("{"," ").replace("}"," ")
    code = re.sub(r"""#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'""",mask,text)
    matches=[]
    for server in re.finditer(r'(?m)^[ \t]*server\s*\{', code):
        depth=1
        for token in re.finditer(r'[{}]',code[server.end():]):
            depth+=1 if token[0]=='{' else -1
            if depth:continue
            end=server.end()+token.start()
            block=code[server.end():end]
            names=re.findall(r'\bserver_name\s+([^;]+);',block)
            if (any(domain in s.replace('"','').replace("'","").split() for s in names)
               and re.search(r'\blisten\s+(?:\S+:)?443\b[^;]*\bssl\b',block)):
                if re.search(r'\blocation\s+[^;{]*?/cv(?:/|\s|\{|$)',block):
                    raise SystemExit('现有站点已有 /cv/ 配置，未覆盖。')
                matches.append((server.end(),INCLUDE in block))
            break
    return matches

def main():
    dump=subprocess.check_output(['nginx','-T'],stderr=subprocess.DEVNULL).decode()
    found=[]
    for line in re.findall(r'^# configuration file (/.+):$',dump,re.M):
        path=Path(line).resolve()
        raw=path.read_text()
        for pos,installed in candidate(raw,os.environ['ARK_DOMAIN']):
            found.append((path,raw,pos,installed))
    if len(found)!=1:raise SystemExit('无法唯一定位指定域名的 HTTPS 站点，未改动 Nginx。')
    path,raw,pos,installed=found[0]
    if sys.argv[1]=='add' and not installed:
        import shutil
        backup=Path(sys.argv[2])
        shutil.copy2(path,backup/'site.conf')
        (backup/'site.path').write_text(str(path))
        if path.read_text()!=raw:raise SystemExit('站点配置刚刚发生变化，停止修改。')
        path.write_text(raw[:pos]+'\n    '+INCLUDE+raw[pos:])
    if sys.argv[1]=='check': print(path)
if __name__=='__main__':main()

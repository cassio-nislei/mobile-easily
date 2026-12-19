import re

# Caminho relativo ao projeto Delphi, que fica na raiz (fora de prj_painelweb/)
path = r'..\Udashboard.dfm'
with open(path, 'r', encoding='latin-1') as f:
    lines = f.read().split('\n')

results = []
i = 0
while i < len(lines):
    m = re.match(r'\s*object (query\w*): TFDQuery', lines[i])
    if m:
        name = m.group(1)
        i += 1
        # find SQL.Strings block
        while i < len(lines) and 'SQL.Strings' not in lines[i]:
            i += 1
        if i >= len(lines):
            break
        i += 1  # skip 'SQL.Strings = ('
        frags = []
        while i < len(lines):
            line = lines[i]
            stripped = line.strip()
            i += 1
            if not stripped:
                continue
            if stripped == ')':
                break
            if stripped.startswith("'"):
                # strip leading quote(s)
                # Handle: 'text' +   or 'text')   or '  (empty)
                inner = stripped[1:]
                if inner.endswith("')"):
                    inner = inner[:-2]
                    frags.append(inner)
                    break
                elif inner.endswith("' +"):
                    inner = inner[:-3]
                    frags.append(inner)
                else:
                    # single-line: 'text')
                    frags.append(inner[:-1])
                    break
        sql = ''.join(frags).replace("''", "'")
        results.append((name, sql))
        continue
    i += 1

for name, sql in results:
    print('=' * 15, name, '=' * 15)
    print(sql)
    print()

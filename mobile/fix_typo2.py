#!/usr/bin/env python3
with open('src/components/LancamentoDesossaMiudosScreen.tsx', 'rb') as f:
    content = f.read()

# The function call in file: buscarNomeProdutoDo_pedid (with underscore, lowercase p, missing final 'o')
# Hex: 62 75 73 63 61 72 4e 6f 6d 65 50 72 6f 64 75 74 6f 44 6f 5f 70 65 64 69 64
search = bytes.fromhex('6275736361724e6f6d6550726f6475746f446f5f7065646964')

# Correct function: buscarNomeProdutoDo_pedid (no underscore, uppercase P, with final 'o')
# Hex: 62 75 73 63 61 72 4e 6f 6d 65 50 72 6f 64 75 74 6f 44 6f 50 65 64 69 64 6f
replace = bytes.fromhex('6275736361724e6f6d6550726f6475746f446f50656469646f')

print(f"Search length: {len(search)}, Replace length: {len(replace)}")
print(f"Search: {search}")
print(f"Replace: {replace}")

new_content = content.replace(search, replace)
if new_content == content:
    print("No changes made - search pattern not found!")
else:
    with open('src/components/LancamentoDesossaMiudosScreen.tsx', 'wb') as f:
        f.write(new_content)
    print("Replacement done!")
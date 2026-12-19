#!/usr/bin/env python3
with open('mobile/src/components/LancamentoDesossaMiudosScreen.tsx', 'rb') as f:
    content = f.read()

# Search: buscarNomeProdutoDo_pedid (with underscore, lowercase p, missing final 'o')
# Hex: buscarNomeProdutoDo + _pedid = 6275736361724e6f6d6550726f6475746f446f5f7065646964
search = b'buscarNomeProdutoDo_pedid'

# Replace: buscarNomeProdutoDo_pedid (no underscore, uppercase P, with final 'o')
# Hex: buscarNomeProdutoDo + Pedido = 6275736361724e6f6d6550726f6475746f446f50656469646f
replace = b'buscarNomeProdutoDo_pedid'

print(f"Search bytes: {search.hex()}")
print(f"Replace bytes: {replace.hex()}")

new_content = content.replace(search, replace)
if new_content == content:
    print("No changes made - search pattern not found!")
else:
    with open('mobile/src/components/LancamentoDesossaMiudosScreen.tsx', 'wb') as f:
        f.write(new_content)
    print("Replacement done!")
/**
 * Ícone FontAwesome5 com tamanho/cor padrão do app.
 *
 * Os nomes usados no web (`fas fa-cloud-upload-alt` etc.) são nomes da era
 * FontAwesome 5 e mapeiam 1:1 no glyph set do @expo/vector-icons/FontAwesome5
 * (`cloud-upload-alt`) — sem tabela de renomeação. Ícones `fab` (brands,
 * ex.: bluetooth) usam a prop `marca`.
 */

import Icon from '@expo/vector-icons/FontAwesome5';
import React from 'react';

interface Props {
  nome: React.ComponentProps<typeof Icon>['name'];
  /** Tamanho em pontos (o web usava classes text-xs/sm/lg/xl) */
  tamanho?: number;
  cor?: string;
  /** Ícone de marca (fab) — ex.: bluetooth */
  marca?: boolean;
  /** Estilo regular (far) — ex.: radio não-selecionado (`circle` contornado) */
  regular?: boolean;
}

export default function Icone({ nome, tamanho = 20, cor = '#1F3B56', marca = false, regular = false }: Props) {
  return <Icon name={nome} size={tamanho} color={cor} solid={!marca && !regular} regular={regular} brand={marca} />;
}

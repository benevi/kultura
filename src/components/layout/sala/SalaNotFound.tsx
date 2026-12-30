// ============================================================
// KULTURA — «Página no encontrada» en «Sala», dentro de la zona con sesión
//
// Va dentro del armazón de la app: la cabecera y el menú siguen ahí. Solo se
// carga con `next/dynamic` (`SalaNotFoundLazy`): con la bandera apagada no se
// descargan sus hojas.
// ============================================================

import '@/styles/sala/tokens.css'
import '@/styles/sala/fonts.css'

import { SalaBlockState } from '@/components/sala/SalaBlockState'
import { SalaLink } from '@/components/sala/SalaLink'

interface SalaNotFoundProps {
  title: string
  description: string
  goHome: string
  search: string
}

export function SalaNotFound({ title, description, goHome, search }: SalaNotFoundProps) {
  return (
    <main id="main" tabIndex={-1} data-sala-not-found="" className="page-grid [&>*]:max-w-6xl py-6 md:py-8 font-sala-text text-sala-ink outline-none">
      <SalaBlockState
        headingLevel={1}
        title={title}
        description={description}
        action={
          <SalaLink variant="standalone" href="/home">
            {goHome}
          </SalaLink>
        }
        secondary={
          <SalaLink variant="standalone" href="/search">
            {search}
          </SalaLink>
        }
      />
    </main>
  )
}

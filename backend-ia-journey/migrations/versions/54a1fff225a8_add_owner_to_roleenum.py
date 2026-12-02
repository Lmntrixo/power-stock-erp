"""add owner to roleenum

Revision ID: 54a1fff225a8
Revises: 91786f50b76d
Create Date: 2026-12-02 21:46:59.815255

Cette migration corrige une dette du Sprint 2 :
le type PostgreSQL 'roleenum' a ete cree avec les valeurs
'admin, manager, cashier', mais le code utilise 'owner' depuis
le renommage 'admin' -> 'owner'.

En local, le ALTER avait ete fait manuellement (via psql),
mais jamais capture dans une migration. Resultat : sur une base
vierge (CI, nouveau dev, prod), le type n'a pas 'owner' et les
INSERT echouent.

IF NOT EXISTS rend la migration idempotente : elle peut etre
jouee sur une DB qui a deja 'owner' (cas local).

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '54a1fff225a8'
down_revision: Union[str, Sequence[str], None] = '91786f50b76d'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ALTER TYPE ADD VALUE ne peut pas s'executer dans une transaction
    # en PostgreSQL < 12. Avec PG 12+, c'est OK MAIS il faut utiliser
    # autocommit_block() pour ne pas wrapper la commande dans une
    # transaction Alembic.
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE roleenum ADD VALUE IF NOT EXISTS 'owner'")

def downgrade() -> None:
    # On ne peut PAS retirer une valeur d'un enum PostgreSQL sans
    # recreer le type entier (dangereux). On laisse 'owner' en place
    # meme en cas de downgrade.
    pass

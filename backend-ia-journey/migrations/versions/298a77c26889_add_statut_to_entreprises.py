"""add statut to entreprises

Revision ID: 298a77c26889
Revises: 09af1fd3d579
Create Date: 2026-12-13 09:49:11.624881

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '298a77c26889'
down_revision: Union[str, Sequence[str], None] = '09af1fd3d579'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Création du type ENUM PostgreSQL s'il n'existe pas encore
    statut_enum = sa.Enum("en_attente", "actif", "suspendu", name="statut_entreprise_enum")
    statut_enum.create(op.get_bind(), checkfirst=True)

    # 2. Ajout de la colonne avec valeur par défaut 'en_attente' pour les futures inscriptions
    op.add_column(
        "entreprises",
        sa.Column(
            "statut",
            statut_enum,
            nullable=False,
            server_default="en_attente",
        ),
    )

    # 3. IMPORTANT : Les entreprises déjà existantes passent automatiquement à 'actif'
    op.execute("UPDATE entreprises SET statut = 'actif'")


def downgrade() -> None:
    op.drop_column("entreprises", "statut")
    sa.Enum("en_attente", "actif", "suspendu", name="statut_entreprise_enum").drop(
        op.get_bind(), checkfirst=True
    )

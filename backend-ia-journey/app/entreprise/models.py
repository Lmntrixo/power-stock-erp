import enum
from sqlalchemy import Column, Boolean, Enum as SQLEnum, Integer, String, ForeignKey, DateTime, func
from sqlalchemy.orm import relationship
from app.core.database.connection import Base
from app.core.models import BaseModelMixin, TenantMixin


# Statuts possibles d'une entreprise pour contrôler l'accès avant les pilotes
class StatutEntreprise(str, enum.Enum):
    en_attente = "en_attente"  # Nouvelle inscription bloquée jusqu'à validation manuelle
    actif = "actif"            # Entreprise validée : accès complet au SaaS
    suspendu = "suspendu"      # Compte suspendu (impayé ou fin de pilote)


class Entreprise(Base, BaseModelMixin):
    __tablename__ = "entreprises"
    # id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, unique=True)
    business_type = Column(String(255), nullable=False)
    address = Column(String(255), nullable=True)
    phone_number = Column(String(20), nullable=True)
    email = Column(String(255), nullable=True, unique=True)
    currency = Column(String(10), default="XAF", nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)

    # Colonne de contrôle d'accès : toute nouvelle inscription démarre en attente
    statut = Column(
        SQLEnum(StatutEntreprise, name="statut_entreprise_enum"),
        default=StatutEntreprise.en_attente,
        nullable=False,
    )

    # Nouvelles colonnes
    niu = Column(String(50), nullable=True)              # Numéro d'Identifiant Unique (DGI)
    logo_url = Column(String(500), nullable=True)        # Chemin vers le logo
    legal_mention = Column(String(255), nullable=True)   # Ex: "Pharmacie autorisée N°XXXX"
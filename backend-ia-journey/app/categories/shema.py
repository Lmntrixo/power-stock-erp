from pydantic import BaseModel, Field, ConfigDict, field_validator
from uuid import UUID as uuid
from typing import Optional

def _empty_to_none(v):
    """convertit '' en None pour les champs Optional[uuid]"""
    if isinstance(v,str) and v.strip() == "":
        return None
    return v

class CategoryCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    parent_id: Optional[uuid]= None

    model_config=ConfigDict(extra="forbid")

    _v_parent = field_validator("parent_id", mode="before")(_empty_to_none)

class CategoryUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    parent_id: Optional[uuid] = None

    model_config = ConfigDict(extra="forbid")

    _v_parent = field_validator("parent_id", mode="before")(_empty_to_none)

class CategoryResponse(BaseModel):
    id: uuid
    entreprise_id: uuid
    name: str
    parent_id: Optional[uuid] = None

    model_config = ConfigDict(from_attributes=True)
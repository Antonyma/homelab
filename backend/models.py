from datetime import datetime, timezone

from pydantic import BaseModel, Field


class AgentSample(BaseModel):
    """Muestra que envía el agente de Windows con POST /api/agent (contrato estable)."""

    hostname: str = Field(default="", max_length=64)
    cpu_percent: float = Field(ge=0, le=100)
    gpu_percent: float | None = Field(default=None, ge=0, le=100)
    gpu_temp_c: float | None = Field(default=None, ge=-50, le=150)
    cpu_temp_c: float | None = Field(default=None, ge=-50, le=150)
    ram_percent: float = Field(ge=0, le=100)
    ram_used_gb: float = Field(default=0, ge=0)
    ram_total_gb: float = Field(default=0, ge=0)
    disk_percent: float = Field(default=0, ge=0, le=100)
    net_sent_mb: float = Field(default=0, ge=0)
    net_recv_mb: float = Field(default=0, ge=0)
    net_sent_mbps: float = Field(default=0, ge=0)
    net_recv_mbps: float = Field(default=0, ge=0)
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

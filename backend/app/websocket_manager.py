"""
ORBITGUARD — WebSocket Connection Manager
Manages real-time data broadcast to connected frontend clients.
"""

import json
import logging
from typing import List, Dict, Set
from fastapi import WebSocket

logger = logging.getLogger("orbitguard.websocket")


class ConnectionManager:
    """Manages WebSocket connections and broadcasts"""

    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.subscriptions: Dict[str, Set[int]] = {}  # connection_id -> set of norad_ids

    async def connect(self, websocket: WebSocket):
        """Accept and register a new WebSocket connection"""
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(f"WebSocket connected. Total connections: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        """Remove a disconnected WebSocket"""
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
        logger.info(f"WebSocket disconnected. Total connections: {len(self.active_connections)}")

    async def broadcast_json(self, data: dict):
        """Broadcast JSON data to all connected clients"""
        if not self.active_connections:
            return

        message = json.dumps(data, default=str)
        disconnected = []

        for connection in self.active_connections:
            try:
                await connection.send_text(message)
            except Exception as e:
                logger.warning(f"Failed to send to client: {e}")
                disconnected.append(connection)

        # Clean up disconnected clients
        for conn in disconnected:
            self.disconnect(conn)

    async def send_personal(self, websocket: WebSocket, data: dict):
        """Send data to a specific client"""
        try:
            message = json.dumps(data, default=str)
            await websocket.send_text(message)
        except Exception as e:
            logger.warning(f"Failed to send personal message: {e}")

    async def broadcast_alert(self, alert_type: str, data: dict):
        """Broadcast a risk alert to all clients"""
        message = {
            "type": "alert",
            "alert_type": alert_type,
            "data": data,
        }
        await self.broadcast_json(message)

    @property
    def connection_count(self) -> int:
        return len(self.active_connections)

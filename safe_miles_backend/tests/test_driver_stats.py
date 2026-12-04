import uuid

from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.orm import Session

from app.services.driver_stats_service import get_driver_stats
from tests.conftest import build_registration


def test_driver_stats_uses_one_grouped_query(
    client: TestClient,
    csrf_headers: dict[str, str],
    db_session: Session,
) -> None:
    driver_ids: list[uuid.UUID] = []
    for index in range(3):
        response = client.post(
            "/api/v1/auth/register",
            json=build_registration(
                email=f"stats{index}@example.com",
                username=f"stats.user{index}",
                full_name=f"Stats User {index}",
            ),
            headers=csrf_headers,
        )
        assert response.status_code == 201, response.text
        driver_ids.append(uuid.UUID(response.json()["id"]))

    statements: list[str] = []

    def capture_statement(
        _connection,
        _cursor,
        statement: str,
        _parameters,
        _context,
        _executemany,
    ) -> None:
        statements.append(statement)

    event.listen(db_session.bind, "before_cursor_execute", capture_statement)
    try:
        stats = get_driver_stats(db_session, driver_ids)
    finally:
        event.remove(
            db_session.bind,
            "before_cursor_execute",
            capture_statement,
        )

    assert set(stats) == set(driver_ids)
    assert len(statements) == 1
    assert all(item.rating_count == 0 for item in stats.values())
    assert all(item.completed_trips == 0 for item in stats.values())

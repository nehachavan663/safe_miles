from fastapi.testclient import TestClient


def test_verification_and_admin_document_routes_are_not_exposed(
    client: TestClient,
) -> None:
    paths = client.get("/openapi.json").json()["paths"]

    assert not any(
        path.startswith("/api/v1/verifications")
        or path.startswith("/api/v1/admin/verifications")
        for path in paths
    )
    assert client.get("/api/v1/verifications/me").status_code == 404
    assert client.get("/api/v1/admin/verifications").status_code == 404
    assert client.get("/api/v1/admin/verifications/stats").status_code == 404

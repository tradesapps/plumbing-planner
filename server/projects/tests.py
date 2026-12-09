import json

from django.test import TestCase

from .models import Project


class ProjectApiTests(TestCase):
    def test_post_stores_the_document_and_get_returns_it(self):
        document = {"name": "Hall bath", "runs": [{"id": "main-drain"}]}
        created = self.client.post(
            "/api/projects",
            data=json.dumps(document),
            content_type="application/json",
        )
        self.assertEqual(created.status_code, 201)
        body = created.json()
        self.assertIn("id", body)
        row = Project.objects.get(pk=body["id"])
        self.assertEqual(row.name, "Hall bath")
        self.assertEqual(row.data, document)
        self.assertIsNotNone(row.created)
        self.assertIsNotNone(row.updated)

        fetched = self.client.get(f"/api/projects/{body['id']}")
        self.assertEqual(fetched.status_code, 200)
        self.assertEqual(fetched.json(), document)
        self.assertEqual(fetched["Access-Control-Allow-Origin"], "*")

    def test_list_and_missing(self):
        self.client.post("/api/projects", data=json.dumps({"name": "One"}), content_type="application/json")
        listed = self.client.get("/api/projects")
        self.assertEqual(listed.status_code, 200)
        projects = listed.json()["projects"]
        self.assertEqual(len(projects), 1)
        self.assertEqual(projects[0]["name"], "One")
        self.assertIn("created", projects[0])
        self.assertIn("updated", projects[0])

        missing = self.client.get("/api/projects/00000000-0000-0000-0000-000000000000")
        self.assertEqual(missing.status_code, 404)
        bad = self.client.post("/api/projects", data="{", content_type="application/json")
        self.assertEqual(bad.status_code, 400)

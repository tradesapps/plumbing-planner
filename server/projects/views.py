import json

from django.http import HttpRequest, HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .models import Project


def _name(document: object) -> str:
    if isinstance(document, dict):
        value = document.get("name")
        if isinstance(value, str) and value.strip():
            return value.strip()[:200]
    return "Untitled"


@csrf_exempt
def projects(request: HttpRequest) -> HttpResponse:
    if request.method == "GET":
        rows = [
            {
                "id": str(row.id),
                "name": row.name,
                "created": row.created.isoformat(),
                "updated": row.updated.isoformat(),
            }
            for row in Project.objects.all()
        ]
        return JsonResponse({"projects": rows})
    if request.method != "POST":
        return JsonResponse({"error": "not found"}, status=404)
    try:
        document = json.loads(request.body.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return JsonResponse({"error": "invalid json"}, status=400)
    row = Project.objects.create(name=_name(document), data=document)
    return JsonResponse({"id": str(row.id)}, status=201)


@csrf_exempt
def project_detail(request: HttpRequest, project_id: str) -> HttpResponse:
    if request.method != "GET":
        return JsonResponse({"error": "not found"}, status=404)
    try:
        row = Project.objects.get(pk=project_id)
    except (Project.DoesNotExist, ValueError):
        return JsonResponse({"error": "not found"}, status=404)
    return JsonResponse(row.data, safe=False)

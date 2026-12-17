from __future__ import annotations

import ast
import re
from pathlib import Path
from typing import Any, Dict, List, Set


ROUTE_PATTERNS = [
    re.compile(r'@(?:app|router)\.(get|post|put|patch|delete)\(\s*["\']([^"\']+)["\']', re.IGNORECASE),
    re.compile(r'@(?:GetMapping|PostMapping|PutMapping|DeleteMapping|RequestMapping)\(\s*["\']([^"\']+)["\']'),
    re.compile(r'(?:app|router)\.(get|post|put|patch|delete)\(\s*["\']([^"\']+)["\']'),
]

JS_IMPORT_PATTERN = re.compile(r'''(?:import\s+.*?\s+from\s+["']([^"']+)["']|require\(\s*["']([^"']+)["']\s*\))''')
JAVA_IMPORT_PATTERN = re.compile(r'^\s*import\s+([\w\.]+);', re.MULTILINE)


def _extract_python_info(file_path: Path) -> Dict[str, Any]:
    imports: List[str] = []
    functions: List[str] = []
    classes: List[str] = []
    try:
        source = file_path.read_text(encoding="utf-8", errors="ignore")
        tree = ast.parse(source)
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                for alias in node.names:
                    imports.append(alias.name)
            elif isinstance(node, ast.ImportFrom) and node.module:
                imports.append(node.module)
            elif isinstance(node, ast.FunctionDef):
                functions.append(node.name)
            elif isinstance(node, ast.ClassDef):
                classes.append(node.name)
    except SyntaxError:
        source = file_path.read_text(encoding="utf-8", errors="ignore")
    except Exception:
        source = ""

    routes: List[str] = []
    for pattern in ROUTE_PATTERNS:
        for match in pattern.findall(source):
            if isinstance(match, tuple):
                routes.append(" ".join(m.upper() if idx == 0 and m.lower() in {"get", "post", "put", "patch", "delete"} else m for idx, m in enumerate(match)))
            else:
                routes.append(str(match))

    return {
        "imports": sorted(set(imports)),
        "functions": functions[:50],
        "classes": classes[:30],
        "routes": sorted(set(routes)),
    }


def _extract_generic_info(file_path: Path) -> Dict[str, Any]:
    source = file_path.read_text(encoding="utf-8", errors="ignore")
    imports: List[str] = []
    if file_path.suffix in {".js", ".ts", ".jsx", ".tsx"}:
        for m1, m2 in JS_IMPORT_PATTERN.findall(source):
            imports.append(m1 or m2)
    elif file_path.suffix == ".java":
        imports.extend(JAVA_IMPORT_PATTERN.findall(source))

    routes: List[str] = []
    for pattern in ROUTE_PATTERNS:
        for match in pattern.findall(source):
            routes.append(" ".join(match) if isinstance(match, tuple) else str(match))

    return {
        "imports": sorted(set(imports)),
        "functions": [],
        "classes": [],
        "routes": sorted(set(routes)),
    }


def analyze_workspace(
    workspace_path: str,
    changed_files: List[str] | None = None,
) -> Dict[str, Any]:
    """Deterministically analyzes repository structure, AST/imports, changed files, and API routes."""
    root = Path(workspace_path)
    if not root.exists():
        raise FileNotFoundError(f"Workspace path does not exist: {workspace_path}")

    ignored_dirs = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", "target"}
    source_exts = {".py", ".ts", ".tsx", ".js", ".jsx", ".java"}

    files_scanned: List[str] = []
    dependency_graph: Dict[str, List[str]] = {}
    api_endpoints: List[Dict[str, str]] = []
    test_files: List[str] = []
    module_map: Dict[str, List[str]] = {}

    for path in root.rglob("*"):
        if not path.is_file():
            continue
        if any(part in ignored_dirs for part in path.parts):
            continue
        if path.suffix not in source_exts:
            continue

        rel = path.relative_to(root).as_posix()
        files_scanned.append(rel)
        module_name = rel.split("/")[0] if "/" in rel else "root"
        module_map.setdefault(module_name, []).append(rel)

        if "test" in rel.lower() or rel.startswith("tests/"):
            test_files.append(rel)

        info = _extract_python_info(path) if path.suffix == ".py" else _extract_generic_info(path)
        dependency_graph[rel] = info["imports"]
        for r in info["routes"]:
            api_endpoints.append({"file": rel, "route": r})

    normalized_changed = [c.replace("\\", "/").lstrip("./") for c in (changed_files or []) if c.strip()]
    if not normalized_changed:
        # If no explicit diff provided, treat non-test source files as the active analysis scope
        normalized_changed = [f for f in files_scanned if f not in test_files][:10]

    affected_modules: Set[str] = set()
    changed_stems: Set[str] = set()
    for cf in normalized_changed:
        mod = cf.split("/")[0] if "/" in cf else "root"
        affected_modules.add(mod)
        changed_stems.add(Path(cf).stem.lower())

    # Traverse reverse dependency edges: if file B imports something matching changed file A, B is also affected
    reverse_impacted: Set[str] = set(normalized_changed)
    for file_rel, imps in dependency_graph.items():
        imp_joined = " ".join(imps).lower()
        for stem in changed_stems:
            if stem and stem in imp_joined:
                reverse_impacted.add(file_rel)
                affected_modules.add(file_rel.split("/")[0] if "/" in file_rel else "root")

    api_changes = [ep for ep in api_endpoints if ep["file"] in reverse_impacted]
    regression_risks: List[Dict[str, Any]] = []
    for mod in sorted(affected_modules):
        mod_files = [f for f in reverse_impacted if (f.split("/")[0] if "/" in f else "root") == mod]
        risk_level = "high" if any(ep["file"] in mod_files for ep in api_changes) or len(mod_files) >= 3 else "medium"
        regression_risks.append({
            "module": mod,
            "risk_level": risk_level,
            "impacted_files": sorted(mod_files),
            "reason": (
                f"Module '{mod}' has {len(mod_files)} directly modified or downstream-dependent file(s)"
                + (" including API route definitions." if risk_level == "high" else ".")
            ),
        })

    summary = (
        f"Analyzed {len(files_scanned)} source files across {len(module_map)} module(s). "
        f"Evaluated {len(normalized_changed)} changed file(s), identifying {len(affected_modules)} affected module(s), "
        f"{len(api_changes)} impacted API endpoint(s), and {len(test_files)} candidate test file(s)."
    )

    return {
        "total_files_scanned": len(files_scanned),
        "changed_files": normalized_changed,
        "affected_modules": sorted(affected_modules),
        "reverse_impacted_files": sorted(reverse_impacted),
        "dependency_graph": dependency_graph,
        "api_changes": api_changes,
        "regression_risks": regression_risks,
        "discovered_test_files": sorted(test_files),
        "summary": summary,
    }

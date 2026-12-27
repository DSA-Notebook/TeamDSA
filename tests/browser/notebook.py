"""With yarn start running, run python tests/browser/notebook.py.
Requires pip install playwright and playwright install chromium.
Uses a fresh browser context and only addresses its own notebook via MCP.
"""
import json
from itertools import combinations, count
from uuid import uuid4

from playwright.sync_api import expect, sync_playwright

URL = "http://localhost:3001"


def connect(page, notebook_id):
    headers = {"Accept": "application/json, text/event-stream"}
    ids = count(1)

    def rpc(method, params):
        body = dict(jsonrpc="2.0", method=method, params=params)
        if not method.startswith("notifications/"):
            body["id"] = next(ids)
        response = page.request.post(URL + "/mcp?profile=core", data=body, headers=headers)
        assert response.ok, response.status
        if "mcp-session-id" in response.headers:
            headers["Mcp-Session-Id"] = response.headers["mcp-session-id"]
        if "id" in body:
            return json.loads(response.text().split("data: ")[-1])["result"]

    rpc("initialize", dict(protocolVersion="2025-03-26", capabilities={},
                           clientInfo=dict(name="notebook-test", version="1")))
    rpc("notifications/initialized", {})
    tools = {tool["name"] for tool in rpc("tools/list", {})["tools"]}
    assert len(tools) <= 35
    assert {"create_problem_lesson", "validate_lesson"} <= tools

    def call(name, **arguments):
        result = rpc("tools/call", dict(name=name, arguments=arguments))
        assert not result.get("isError"), result
        return json.loads(result["content"][0]["text"])

    for _ in range(100):
        for session in call("list_sessions")["sessions"]:
            if session["notebookId"] == notebook_id and session["connected"]:
                target = {k: session[k] for k in ("sessionId", "notebookId", "pageId")}
                return lambda name, **args: call(name, **target, **args)
        page.wait_for_timeout(200)
    raise AssertionError("Missing browser bridge for test notebook")


def check_controls(page):
    controls = page.locator(".nb-approaches, .nb-organized, .notebook-lesson-restore, .nb-batch-notice")
    boxes = [node.bounding_box() for node in controls.all() if node.is_visible()]
    for box in boxes:
        for axis, size in (("x", "width"), ("y", "height")):
            assert 0 <= box[axis] <= page.viewport_size[size] - box[size], box
    for a, b in combinations(boxes, 2):
        assert any(a[k] + a[s] <= b[k] or b[k] + b[s] <= a[k]
                   for k, s in (("x", "width"), ("y", "height"))), (a, b)


def run(page):
    nid = str(uuid4())
    seed = dict(id=nid, activePageId="test", title="Regression", ownerType="guest",
                createdAt=1, updatedAt=1, pages=[dict(id="test", lessonId=nid,
                name="Test", orderIndex=0, elements=[], createdAt=1, updatedAt=1)])
    page.add_init_script("""if (!sessionStorage.seeded) {
        sessionStorage.seeded = 'yes';
        localStorage.smart_zero_notebooks_v1 = JSON.stringify([%s]);
        localStorage.smart_zero_active_notebook_id = %s;
    }""" % (json.dumps(seed), json.dumps(nid)))
    page.goto(URL, wait_until="networkidle")
    test = page.get_by_test_id
    status = test("workspace-save-status")
    expect(status).to_have_attribute("data-state", "saved")
    assert page.evaluate("localStorage.getItem('smart_zero_notebooks_v1')") is None
    mcp = connect(page, nid)

    # Fail only notebook writes. Keep the real DB, transactions and retry path.
    page.evaluate("""() => {
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function(...args) {
            if (this.name === 'books') throw new DOMException('Full', 'QuotaExceededError');
            return put.apply(this, args);
        };
        globalThis.restorePut = () => { IDBObjectStore.prototype.put = put; };
    }""")
    lesson = dict(batchId="test", title="Maximum", statement="Return the largest value.",
                  difficulty="easy", initialStructures=[
                      dict(tool="create_array", args=dict(id="nums", values=[3, 8, 5]))],
                  approaches=[dict(title="Scan", code="return max(nums)")],
                  checkpoints=[dict(title="Compare", explanation="Eight beats three.", codeLine=1)])
    mcp("create_problem_lesson", **lesson)
    expect(status).to_contain_text("Save failed")
    expect(status.get_by_text("Export backup")).to_be_visible()
    page.evaluate("restorePut()")
    status.get_by_text("Retry").click()
    expect(status).to_have_attribute("data-state", "saved")
    assert mcp("validate_lesson")["ok"]
    problem = page.locator(".nb-block--problem")
    expect(problem).to_be_visible()
    # Let the initial lesson camera animation finish before measuring manual zoom.
    page.wait_for_timeout(1200)
    before = problem.bounding_box()["width"]
    page.locator(".zoom-in-button").first.click()
    page.wait_for_function("w => document.querySelector('.nb-block--problem').getBoundingClientRect().width > w", arg=before)
    page.locator(".zoom-out-button").first.click()
    test("notebook-outline-toggle").click()
    page.get_by_label("Organize workspace").select_option("grid")
    restore = page.get_by_text("Restore previous layout")
    expect(restore).to_be_visible()
    for width in (1420, 390, 1420):
        page.set_viewport_size(dict(width=width, height=880))
        page.wait_for_timeout(400)
        check_controls(page)
    restore.click()
    expect(restore).to_be_hidden()
    expect(status).to_have_attribute("data-state", "saved")
    page.reload(wait_until="networkidle")
    expect(problem).to_contain_text("Maximum")
    assert connect(page, nid)("validate_lesson")["ok"]

    problem.locator(".nb-problem-title").click()
    page.locator(".nb-bookmark").click()
    test("notebook-outline-toggle").click()
    for category in ("problems", "bookmarks"):
        test("outline-filter-" + category).click()
        expect(test("outline-search-results")).to_contain_text("Maximum")
    test("notebook-outline-close").click()
    problem.get_by_label("Focus problem").click()
    expect(page.locator(".nb-block--section")).to_have_count(0)
    page.locator(".nb-focus-exit").click()
    page.locator(".nb-section-header").hover()
    page.get_by_label("Hide solution", exact=True).click()
    code = page.locator(".nb-code-view")
    expect(code).to_have_count(0)
    page.locator(".nb-reveal").click()
    expect(code).to_have_count(1)

    def tab(name):
        page.locator(".nb-approaches").get_by_role("button", name=name, exact=True).click()

    tab("Approach")
    page.get_by_label("Approach name").fill("Sort")
    tab("Create")
    expect(code).to_have_count(0)
    tab("Approach 1")
    expect(code).to_have_count(1)
    tab("Compare")
    comparison = test("approach-comparison")
    expect(comparison).to_contain_text("Sort")
    expect(comparison).to_contain_text("Measured operations")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport=dict(width=1420, height=880))
        page.set_default_navigation_timeout(120000)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        run(page)
        assert not errors, errors
        browser.close()
        print("Browser and core MCP regression passed")

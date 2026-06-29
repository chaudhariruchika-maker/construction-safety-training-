from __future__ import annotations

import asyncio
import base64
import json
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from pathlib import Path

import requests
import websockets
from PIL import Image, ImageOps, ImageDraw


ROOT = Path(__file__).resolve().parents[1]
FIGURES_DIR = ROOT / "paper" / "figures"
EDGE_PATH = Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe")
CDP_PORT = 9222


class CdpPage:
    def __init__(self, websocket_url: str):
        self.websocket_url = websocket_url
        self._conn = None
        self._next_id = 0

    async def __aenter__(self) -> "CdpPage":
        self._conn = await websockets.connect(self.websocket_url, max_size=None)
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        if self._conn:
            await self._conn.close()

    async def send(self, method: str, params: dict | None = None) -> dict:
        self._next_id += 1
        payload = {"id": self._next_id, "method": method, "params": params or {}}
        await self._conn.send(json.dumps(payload))
        while True:
            raw = await self._conn.recv()
            message = json.loads(raw)
            if message.get("id") != self._next_id:
                continue
            if "error" in message:
                raise RuntimeError(f"CDP error for {method}: {message['error']}")
            return message.get("result", {})

    async def evaluate(self, expression: str) -> dict:
        return await self.send(
            "Runtime.evaluate",
            {
                "expression": expression,
                "awaitPromise": True,
                "returnByValue": True,
            },
        )

    async def wait_for(self, expression: str, timeout: float = 60.0, interval: float = 0.5) -> None:
        deadline = time.time() + timeout
        while time.time() < deadline:
            result = await self.evaluate(f"Boolean({expression})")
            if result.get("result", {}).get("value") is True:
                return
            await asyncio.sleep(interval)
        raise TimeoutError(f"Timed out waiting for: {expression}")

    async def screenshot(self, output_path: Path) -> None:
        result = await self.send("Page.captureScreenshot", {"format": "png", "fromSurface": True})
        output_path.write_bytes(base64.b64decode(result["data"]))


def wait_for_cdp_version(timeout: float = 15.0) -> dict:
    deadline = time.time() + timeout
    url = f"http://127.0.0.1:{CDP_PORT}/json/version"
    while time.time() < deadline:
        try:
            response = requests.get(url, timeout=1)
            response.raise_for_status()
            return response.json()
        except Exception:
            time.sleep(0.25)
    raise RuntimeError("Edge remote debugging endpoint did not start.")


def create_page_target(url: str) -> dict:
    endpoint = f"http://127.0.0.1:{CDP_PORT}/json/new?{urllib.parse.quote(url, safe=':/?=&')}"
    response = requests.put(endpoint, timeout=10)
    response.raise_for_status()
    return response.json()


def stop_browser(process: subprocess.Popen | None, profile_dir: Path) -> None:
    if process and process.poll() is None:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
    shutil.rmtree(profile_dir, ignore_errors=True)


def build_exterior_composite(left_path: Path, right_path: Path, output_path: Path) -> None:
    left = Image.open(left_path).convert("RGB")
    right = Image.open(right_path).convert("RGB")

    target_height = 780
    left = ImageOps.contain(left, (1200, target_height))
    right = ImageOps.contain(right, (1200, target_height))

    gap = 36
    pad = 30
    canvas = Image.new(
        "RGB",
        (left.width + right.width + gap + pad * 2, max(left.height, right.height) + pad * 2),
        (248, 248, 248),
    )
    draw = ImageDraw.Draw(canvas)

    left_y = pad + (max(left.height, right.height) - left.height) // 2
    right_y = pad + (max(left.height, right.height) - right.height) // 2
    canvas.paste(left, (pad, left_y))
    canvas.paste(right, (pad + left.width + gap, right_y))

    # Thin neutral border so the composite reads cleanly in Word/PDF exports.
    draw.rectangle((0, 0, canvas.width - 1, canvas.height - 1), outline=(180, 180, 180), width=2)
    canvas.save(output_path)


async def capture_examples() -> None:
    if not EDGE_PATH.exists():
        raise FileNotFoundError(f"Edge not found at {EDGE_PATH}")

    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    profile_dir = Path(tempfile.mkdtemp(prefix="gmodel-paper-cdp-"))
    process = None
    try:
        process = subprocess.Popen(
            [
                str(EDGE_PATH),
                f"--remote-debugging-port={CDP_PORT}",
                f"--user-data-dir={profile_dir}",
                "--headless",
                "--disable-gpu",
                "--no-first-run",
                "--no-default-browser-check",
                "--window-size=1600,900",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        wait_for_cdp_version()
        target = create_page_target("http://127.0.0.1:8080/construction.html?trainingSite=web-link")

        async with CdpPage(target["webSocketDebuggerUrl"]) as page:
            await page.send("Page.enable")
            await page.send("Runtime.enable")
            await page.send(
                "Emulation.setDeviceMetricsOverride",
                {
                    "width": 1600,
                    "height": 900,
                    "deviceScaleFactor": 1,
                    "mobile": False,
                },
            )

            await page.wait_for("document.getElementById('startGameOverlay') && !document.getElementById('startGameOverlay').hidden", timeout=30)
            await page.wait_for("typeof window.__GMODEL_START_GAME === 'function'", timeout=60)
            await asyncio.sleep(2)
            await page.screenshot(FIGURES_DIR / "fig_live_start_overlay.png")

            await page.evaluate(
                """
                sessionStorage.setItem('gmodel-ppe-gate-cleared-v1', '1');
                window.__GMODEL_START_GAME('advanced');
                """
            )
            await page.wait_for("document.body.dataset.gameMode === 'advanced'", timeout=60)
            await page.wait_for("document.getElementById('roomHazardPanel') && !document.getElementById('roomHazardPanel').hidden", timeout=120)
            await asyncio.sleep(10)

            await page.evaluate(
                """
                const panel = document.getElementById('roomHazardPanel');
                if (panel) panel.hidden = true;
                """
            )
            await asyncio.sleep(1)
            await page.screenshot(FIGURES_DIR / "fig_live_exterior_overview.png")

            await page.evaluate(
                """
                (() => {
                  const select = document.getElementById('roomTagSelect');
                  if (!select) return false;
                  select.value = 'exterior-ladder-drilling';
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  document.getElementById('jumpRoomTagBtn')?.click();
                  const panel = document.getElementById('roomHazardPanel');
                  if (panel) panel.hidden = true;
                  return true;
                })();
                """
            )
            await asyncio.sleep(2)
            await page.screenshot(FIGURES_DIR / "fig_live_exterior_ladder.png")

            await page.evaluate(
                """
                (() => {
                  const select = document.getElementById('roomTagSelect');
                  if (!select) return false;
                  select.value = 'level1-main-hall';
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  document.getElementById('jumpRoomTagBtn')?.click();
                  return true;
                })();
                """
            )
            await asyncio.sleep(4)
            await page.wait_for("document.querySelectorAll('#roomHazardList li').length > 0", timeout=60)
            await asyncio.sleep(2)
            await page.screenshot(FIGURES_DIR / "fig_live_main_hall_hazards.png")

            await page.evaluate(
                """
                (() => {
                  const select = document.getElementById('roomTagSelect');
                  if (!select) return false;
                  select.value = 'level1-bedroom1-locked';
                  select.dispatchEvent(new Event('change', { bubbles: true }));
                  document.getElementById('jumpRoomTagBtn')?.click();
                  return true;
                })();
                """
            )
            await page.wait_for("document.getElementById('roomHazardPanelTitle') && document.getElementById('roomHazardPanelTitle').textContent.toLowerCase().includes('bedroom')", timeout=60)
            await page.wait_for("document.querySelectorAll('#roomHazardList li').length > 0", timeout=60)
            await asyncio.sleep(3)
            await page.screenshot(FIGURES_DIR / "fig_live_bedroom_hazards.png")

        build_exterior_composite(
            FIGURES_DIR / "fig_live_exterior_overview.png",
            FIGURES_DIR / "fig_live_exterior_ladder.png",
            FIGURES_DIR / "fig_live_site_examples_composite.png",
        )
    finally:
        stop_browser(process, profile_dir)


def main() -> int:
    try:
        asyncio.run(capture_examples())
    except Exception as exc:
        print(f"capture failed: {exc}", file=sys.stderr)
        return 1
    print("Captured live paper examples in paper/figures/")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

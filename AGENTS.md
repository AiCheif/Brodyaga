# Brodyaga — instructions for agents

## YouTube and yt-dlp

- Always use Firefox authentication for YouTube requests made with yt-dlp: `--cookies-from-browser firefox`.
- Include this option directly in every new yt-dlp download, discovery, or metadata script, including calls written in PowerShell, JavaScript, or Python. Do not rely on an external yt-dlp configuration file.
- Use the project's local `Tools/yt-dlp.exe` on Windows when available.
- For YouTube media downloads, explicitly enable the installed Node.js runtime with `--js-runtimes node` (Node.js 22+).
- Follow the existing `Tools/Update-Remixes.ps1` implementation as a reference.
- Never export, copy, print, or commit browser cookies. If Firefox authentication fails, report the error rather than silently switching browsers or retrying anonymously.
- Store downloaded videos, frames, and raw media under `D:\ClubnikaData` (remix media: `D:\ClubnikaData\remixes\media`), outside the Git repository.
- Use `okayanaya` as the media directory name for the internal project ID `new-song`; keep the internal project ID unchanged.

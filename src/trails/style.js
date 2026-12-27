export const styles = `
.yt {--accent:#286047;--twig:#9bad85;line-height:1.55;color:var(--ink,#234336)}
.yt .yt-toolbar {display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:0 0 12px}
.yt .yt-toolbar .chip {padding:6px 11px;font-size:13px}
.yt .yt-toolbar .yt-space {flex:1}
.yt .yt-toolbar .chip svg {width:17px;height:17px}
.yt .yt-toolbar .primary {padding:9px 13px;font-size:14px;margin-left:auto}
.yt details {margin:0 0 10px;padding:3px 0 8px}
.yt .yt-filter {display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:8px}
.yt .yt-filter select {font-size:14px;padding:7px 8px;min-height:38px}
.yt .yt-page {display:flex;align-items:center;gap:5px;font-variant-numeric:tabular-nums;color:var(--pine);font-size:13px}
.yt .yt-page button {border:1px solid #d7dec9;padding:5px;min-width:36px;min-height:36px;border-radius:13px}
.yt .yt-page svg {width:18px;height:18px}
.yt .yt-map {padding:13px 13px 12px;border:1px solid #d6dfc4;border-radius:22px;margin:10px 0;background-color:#eef1df;background-image:radial-gradient(#93a68044 1px,transparent 1px);background-size:16px 16px}
.yt .yt-origin,.yt .yt-edge {position:relative;display:flex;width:100%;align-items:center;justify-content:flex-start;text-align:left;gap:10px;height:auto;min-width:0}
.yt .yt-origin {border-radius:14px;color:#fffef1;background:#215645;padding:12px;gap:11px}
.yt .yt-origin small {color:#dae6ca;font-size:12px}
.yt .yt-origin b {font-size:16px;line-height:1.5}
.yt .yt-seed {display:flex;background:#fff9d7;color:#335a49;border-radius:50%;width:32px;height:32px;flex-shrink:0;align-items:center;justify-content:center}
.yt .yt-branch {display:grid;grid-template-columns:42px minmax(0,1fr);align-items:stretch}
.yt .yt-curve {width:42px;height:100%;min-height:68px}
.yt .yt-branch svg path {stroke-width:1.65;vector-effect:non-scaling-stroke}
.yt .yt-edge {margin-top:8px;min-height:60px;padding:7px 10px;background:#fffdf4;border:1.5px solid #d7ddc9;box-shadow:0 2px 2px #14352008}
.yt .yt-edge[aria-pressed=true] {border-color:var(--accent);box-shadow:0 0 0 1px var(--accent) inset}
.yt .yt-edge b {display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;line-height:1.46;font-size:14px}
.yt .yt-edge small {display:flex;gap:6px;color:var(--accent);font-size:12px;font-weight:660;align-items:baseline;flex-wrap:wrap}
.yt .yt-edge .yt-kind {font-weight:450;color:#586457}
.yt .yt-edge>svg {width:16px;color:var(--accent)}
.yt .yt-pair {background:#fffdf7;border:1px solid #e0decd;padding:13px 15px;border-radius:16px;margin:8px 0 10px}
.yt .yt-pair .copy {font-size:14px;line-height:1.72;margin:6px 0 0}
.yt .yt-pair mark {background:#f7dc9c;color:#533c19;border-radius:4px;padding:1px}
.yt .yt-pair small {margin-top:7px;font-size:12px}
.yt .yt-pair .yt-label {color:var(--accent);font-size:13px;font-weight:680;display:flex;justify-content:space-between;gap:8px;align-items:center}
.yt .yt-pair .link {font-size:13px;min-height:30px}
.yt .yt-title {font-size:15px;font-weight:680;overflow-wrap:anywhere}
.yt .yt-pair+.yt-pair {margin-top:10px}
.yt .yt-evidence {margin-top:14px}
.yt .yt-evidence .row {margin:7px 0}
.yt .yt-evidence h2 {font-size:17px;line-height:1.55;margin:0}
.yt .yt-number {color:var(--pine);font-size:12px;letter-spacing:.05em;font-weight:650}
.yt .yt-crumb {align-items:center;display:flex;gap:10px;min-width:0}
.yt .yt-crumb .link {max-width:calc(100% - 54px)}
.yt .yt-crumb small {padding-left:5px}
.yt .yt-list .line {padding:11px 3px}
@media(max-width:450px) {
 .yt .yt-toolbar .chip {font-size:13px;padding:6px 9px}
 .yt .yt-map {padding:10px 9px}
 .yt .yt-origin {padding:10px}
 .yt .yt-branch {grid-template-columns:37px minmax(0,1fr)}
 .yt .yt-curve {width:37px}
 .yt .yt-edge {gap:4px;padding:7px 8px}
 .yt .yt-pair {padding:10px 12px}
 .yt .yt-toolbar .primary {font-size:13px}
}
@media(max-width:365px) {
 .yt .yt-toolbar:has(>.primary) .chip {flex:1}
 .yt .yt-toolbar .primary {width:100%;margin-left:0}
 .yt .yt-toolbar .yt-number {font-size:11px}
}
@media(hover:hover) {
 .yt .yt-edge:hover {border-color:var(--accent);background:#fff9dc}
 .yt .yt-origin:hover {background:#164738}
}
`

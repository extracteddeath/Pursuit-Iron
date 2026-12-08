// Original weekly muscle-volume track extracted from program-volume-surfaces.js.
 // Display only: values, scaling, color and optional bounds are supplied by the authority adapter.
import {jsx as _jsx,jsxs as _jsxs,Fragment as _Fragment} from 'react/jsx-runtime';
export function OriginalVolumeMeter({name,value:v,scale,minimum:mev=null,maximum:mrv=null,target:tgt=0,color,valueText}){
    const hasBounds=Number.isFinite(mev)&&Number.isFinite(mrv)&&mev>=0&&mrv>=mev;
    return _jsxs("div", { className: "wpb-volume-track",
                    role: "meter", "aria-label": name,
                    "aria-valuemin": 0, "aria-valuemax": scale, "aria-valuenow": v,
                    "aria-valuetext": valueText, children: [_jsxs("div", { className: "wpb-volume-clip", children: [hasBounds && _jsx("div", { className: "wpb-volume-band", style: { left: `${(mev / scale) * 100}%`, width: `${((mrv - mev) / scale) * 100}%` } }), _jsx("div", { className: "wpb-bar", style: { background: color, transform: `translateX(-${100 - Math.min(100, (v / scale) * 100)}%)` } })] }), hasBounds && _jsx("div", { className: "wpb-volume-marker", style: { left: `${(mev / scale) * 100}%` } }), hasBounds && _jsx("div", { className: "wpb-volume-marker wpb-volume-marker--mrv", style: { left: `${(mrv / scale) * 100}%` } }), tgt > 0 && _jsxs(_Fragment, { children: [_jsx("div", { className: "wpb-volume-target-caret", style: { left: `calc(${(tgt / scale) * 100}% - 3px)` } }), _jsx("div", { className: "wpb-volume-marker wpb-volume-marker--target", style: { left: `${(tgt / scale) * 100}%` } })] })] });
}

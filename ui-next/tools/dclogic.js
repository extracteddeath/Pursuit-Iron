// Minimal stand-in for the prototype canvas's DCLogic base class, so a
// board's demo logic can drive its compiled render in tools/proto.html.
export class DCLogic{
    constructor(props){this.props=props??{};this.state={};this._listeners=new Set();}
    setState(u){const next=typeof u==='function'?u(this.state):u;this.state={...this.state,...next};this._listeners.forEach(f=>f());}
    componentDidMount(){}
    componentWillUnmount(){}
}

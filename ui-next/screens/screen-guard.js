// One screen that fails must not take the app with it. React removes everything
// when a screen throws while drawing, which leaves a black page with no way
// back. This keeps the app up, says what happened and leads back.
import {Component,createElement as h} from 'react';
import {DetailBar,Scroll,Note,Button} from '../kit.js';

export class ScreenGuard extends Component{
    constructor(p){super(p);this.state={error:null,at:p.at};}
    static getDerivedStateFromError(error){return {error};}
    // Going to another screen starts clean.
    static getDerivedStateFromProps(p,s){return p.at===s.at?null:{at:p.at,error:null};}
    componentDidCatch(error){console.error(error);}
    render(){
        if(!this.state.error)return this.props.children;
        return h('div',{className:'nx-screen','data-screen-failed':''},
            h(DetailBar,{title:'Something went wrong',onBack:this.props.onBack}),
            h(Scroll,null,
                h(Note,{tone:'ec'},'This screen ran into a problem. What you logged and saved is safe.'),
                h(Button,{kind:'filled',full:true,onClick:()=>this.setState({error:null})},'Try again'),
                h(Button,{kind:'outlined',full:true,onClick:this.props.onHome},'Go to Today')));
    }
}

import {squeeze} from './page-pack.js?v=60'
onmessage = ({data: {id, rest}}) => squeeze(rest).then(
  packed => postMessage({id, packed}, [packed.buffer]),
  e => postMessage({id, problem: String(e)}))

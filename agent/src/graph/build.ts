import { END, MemorySaver, START, StateGraph } from '@langchain/langgraph';
import {
  claimsNode,
  classifyIntent,
  computeReadiness,
  detectLanguage,
  documentsNode,
  policyNode,
  recordIncident,
  renewalNode,
  resolveContext,
  respond,
} from './nodes.js';
import { AgentState, type State } from './state.js';

// Day-1 simplification (SPEC 13A.2): in-memory checkpointer, plain-text clarification instead of interrupt().
export function buildAgentGraph() {
  return new StateGraph(AgentState)
    .addNode('detect_language', detectLanguage)
    .addNode('classify_intent', classifyIntent)
    .addNode('resolve_context', resolveContext)
    .addNode('policy_node', policyNode)
    .addNode('claims_node', claimsNode)
    .addNode('documents_node', documentsNode)
    .addNode('compute_readiness', computeReadiness)
    .addNode('record_incident', recordIncident)
    .addNode('renewal_node', renewalNode)
    .addNode('generate_response', respond)
    .addEdge(START, 'detect_language')
    .addEdge('detect_language', 'classify_intent')
    .addEdge('classify_intent', 'resolve_context')
    .addConditionalEdges('resolve_context', (s: State) => s.route, {
      policy: 'policy_node',
      claims: 'claims_node',
      renewal: 'renewal_node',
      respond: 'generate_response',
    })
    .addEdge('policy_node', 'generate_response')
    .addEdge('claims_node', 'documents_node')
    .addEdge('documents_node', 'compute_readiness')
    .addConditionalEdges(
      'compute_readiness',
      (s: State) => (s.intent === 'REPORT_INCIDENT' && !s.errors.length ? 'record' : 'respond'),
      { record: 'record_incident', respond: 'generate_response' },
    )
    .addEdge('record_incident', 'generate_response')
    .addEdge('renewal_node', 'generate_response')
    .addEdge('generate_response', END)
    .compile({ checkpointer: new MemorySaver() });
}

export type AgentGraph = ReturnType<typeof buildAgentGraph>;

import type { Picture } from '@sveltejs/enhanced-img';
// These are the app's own snapshot fixtures, so the website always shows what the tests verified.
// scripts/fetch-screenshots.mjs reads the paths from the imports in this file.
import resourceTables from '../../../../crates/styrhous/tests/snapshots/boards/a02_pods_table_with_toasts.png?w=360;540;768;1080;1536&enhanced';
import nodes from '../../../../crates/styrhous/tests/snapshots/boards/a04_nodes.png?w=360;540;768;1080;1536&enhanced';
import podInspector from '../../../../crates/styrhous/tests/snapshots/boards/a05_pod_inspector_with_history.png?w=360;540;768;1080;1536&enhanced';
import clusterDiscovery from '../../../../crates/styrhous/tests/snapshots/boards/a10_cluster_discovery.png?w=360;540;768;1080;1536&enhanced';
import helmRelease from '../../../../crates/styrhous/tests/snapshots/boards/a13_helm_release_inspector.png?w=360;540;768;1080;1536&enhanced';
import clusterSwitcher from '../../../../crates/styrhous/tests/snapshots/boards/a16_cluster_switcher.png?w=360;540;768;1080;1536&enhanced';
import logs from '../../../../crates/styrhous/tests/snapshots/boards/l01_logs_following_with_search.png?w=360;540;768;1080;1536&enhanced';
import yamlEditor from '../../../../crates/styrhous/tests/snapshots/boards/y02_editor_completion_problems.png?w=360;540;768;1080;1536&enhanced';

export type Screenshot = Readonly<{ image: Picture; alt: string }>;

export type Feature = Screenshot & Readonly<{ title: string; description: string }>;

export const heroScreenshot: Screenshot = {
  image: podInspector,
  alt: 'Styrhous showing a pod inspector with live CPU and memory usage, opened from its Deployment and ReplicaSet over the pod list'
};

export const helmScreenshot: Screenshot = {
  image: helmRelease,
  alt: 'Styrhous Helm release inspector with revision history and release notes'
};

/** The features shown as enlargeable screenshots on the home page, in reading order. */
export const features: readonly Feature[] = [
  {
    image: resourceTables,
    title: 'Resource tables',
    alt: 'Pod table grouped by namespace with live CPU and memory, one pending and one failed pod',
    description:
      'Status, restarts, CPU and memory, updated live. Group by namespace. Filter to problems and step through them. CRDs get the same columns as kubectl get.'
  },
  {
    image: clusterSwitcher,
    title: 'Cluster switcher',
    alt: 'Cluster switcher with pinned, recent and cloud-discovered clusters',
    description:
      'Pinned and recent clusters, one shortcut each. Unreachable clusters are marked before you switch.'
  },
  {
    image: clusterDiscovery,
    title: 'Cluster discovery',
    alt: 'Cluster discovery listing two EKS clusters with an Add to kubeconfig button',
    description: 'Finds clusters in AWS, Azure and Tailscale and adds them to your kubeconfig.'
  },
  {
    image: logs,
    title: 'Logs',
    alt: 'Log viewer with a volume chart, highlighted search matches and error lines',
    description:
      'Several pods in one timeline. Large logs stay fast. Regex search. Logs from before the last restart.'
  },
  {
    image: yamlEditor,
    title: 'YAML editor',
    alt: 'YAML editor suggesting imagePullPolicy values with documentation',
    description:
      "Completion from your cluster's schema, CRDs included. Errors as you type. Dry run before apply."
  },
  {
    image: nodes,
    title: 'Nodes and debug shells',
    alt: 'Node table with CPU and memory bars and a debug image menu',
    description:
      'Capacity counted the way the scheduler counts it. Overcommit is flagged. Debug shells into nodes and pods with an image you choose.'
  }
];

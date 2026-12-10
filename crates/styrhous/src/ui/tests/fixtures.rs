use super::super::MyEguiApp;
use super::super::state::{
    ClusterConnectionState, ClusterState, ResourceWatchState, SelectedNamespaces, UiState,
};
use crate::api_resource::ApiResource;
use crate::minimal_namespace::MinimalNamespace;
use crate::minimal_resource::MinimalResource;
use crate::resource_catalog::build_resource_navigation;
use crate::resource_table::{CellValue, READY_COLUMN, RESTARTS_COLUMN, STATUS_COLUMN, Tone};
use crate::terminal_launcher::TerminalLauncher;
use crate::worker::WorkerTrait;
use egui_kittest::Harness;
use std::collections::{BTreeMap, HashMap};

/// The application under test, driven by a scripted worker.
pub(super) type AppHarness = Harness<'static, MyEguiApp<crate::worker::MockWorker>>;

/// How many frames [`Harness::run`] may take to settle in the application.
/// egui styles a widget it has not seen before from defaults and repaints, so
/// scrolling rows into view takes a frame or two more than egui_kittest's
/// default of 4.
const APP_MAX_STEPS: u64 = 8;

pub(super) fn application_harness<W: WorkerTrait + 'static>() -> Harness<'static, MyEguiApp<W>> {
    let mut harness = components::test_support::harness_builder()
        .with_max_steps(APP_MAX_STEPS)
        .build_eframe(|cc| MyEguiApp::<W>::new_for_test(cc));
    components::test_support::setup_egui(&mut harness);
    harness
}

pub(super) fn application_harness_with_state(
    state: UiState,
) -> Harness<'static, MyEguiApp<crate::worker::MockWorker>> {
    let mut harness = application_harness();
    harness.state_mut().ui_state = state;
    harness.run();
    harness
}

/// Application harness with `cluster` (key 1) as the only, selected cluster.
pub(super) fn application_harness_with_cluster(
    cluster: ClusterState,
) -> Harness<'static, MyEguiApp<crate::worker::MockWorker>> {
    application_harness_with_state(UiState {
        clusters: HashMap::from([(1, cluster)]),
        next_cluster_key: 1,
        selected_cluster: Some(1),
        ..Default::default()
    })
}

pub(super) fn application_harness_with_terminal<
    W: WorkerTrait + 'static,
    L: TerminalLauncher + 'static,
>() -> Harness<'static, MyEguiApp<W, L>> {
    let mut harness = components::test_support::harness_builder()
        .with_max_steps(APP_MAX_STEPS)
        .build_eframe(|cc| MyEguiApp::<W, L>::new_for_test(cc));
    components::test_support::setup_egui(&mut harness);
    harness
}

pub(super) fn fixture_cluster(cluster_key: i32, name: &str) -> ClusterState {
    ClusterState::for_test(cluster_key, name)
}

pub(super) fn fixture_api_resource(group: &str, kind: &str, name: &str) -> ApiResource {
    ApiResource {
        group: group.into(),
        version: "v1".into(),
        kind: kind.into(),
        name: name.into(),
        namespaced: true,
    }
}

pub(super) fn fixture_cluster_scoped_api_resource(
    group: &str,
    kind: &str,
    name: &str,
) -> ApiResource {
    ApiResource {
        namespaced: false,
        ..fixture_api_resource(group, kind, name)
    }
}

pub(super) fn fixture_resource(index: usize, name: &str) -> MinimalResource {
    MinimalResource {
        uid: format!("fixture-{index}"),
        name: name.into(),
        namespace: Some("kube-system".into()),
        creation_timestamp: Some(time::OffsetDateTime::now_utc() - time::Duration::days(220)),
        controller_owner: None,
        labels: BTreeMap::from([("app.kubernetes.io/name".into(), name.into())]),
        annotations: BTreeMap::new(),
        cells: BTreeMap::from([
            (READY_COLUMN.to_owned(), CellValue::Text("1/1".into())),
            (
                STATUS_COLUMN.to_owned(),
                CellValue::Status {
                    label: "Running".into(),
                    tone: Tone::Success,
                },
            ),
            (RESTARTS_COLUMN.to_owned(), CellValue::Number(0)),
        ]),
        log_containers: Vec::new(),
    }
}

pub(super) fn oracle_resource_table_state() -> UiState {
    let pods = fixture_api_resource("core", "Pod", "pods");
    let core_resources = [
        ("Binding", "bindings"),
        ("ComponentStatus", "componentstatuses"),
        ("ConfigMap", "configmaps"),
        ("Endpoints", "endpoints"),
        ("Event", "events"),
        ("LimitRange", "limitranges"),
        ("Namespace", "namespaces"),
        ("Node", "nodes"),
        ("PersistentVolumeClaim", "persistentvolumeclaims"),
        ("PersistentVolume", "persistentvolumes"),
        ("Pod", "pods"),
        ("PodTemplate", "podtemplates"),
        ("ReplicationController", "replicationcontrollers"),
        ("ResourceQuota", "resourcequotas"),
        ("Secret", "secrets"),
    ]
    .into_iter()
    .map(|(kind, name)| fixture_api_resource("core", kind, name))
    .collect::<Vec<_>>();

    let mut kind = fixture_cluster(2, "kind-kind");
    kind.connection = ClusterConnectionState::Connected;
    kind.namespaces.insert(
        "kube-system".into(),
        MinimalNamespace {
            name: "kube-system".into(),
            labels: Default::default(),
            annotations: Default::default(),
        },
    );
    kind.selected_namespaces = SelectedNamespaces::from(["kube-system"]);
    kind.selected_api_resource = Some(pods.clone());
    let mut discovered_resources = core_resources;
    discovered_resources.extend([
        fixture_api_resource("apps", "Deployment", "deployments"),
        fixture_api_resource(
            "autoscaling",
            "HorizontalPodAutoscaler",
            "horizontalpodautoscalers",
        ),
        fixture_api_resource("batch", "Job", "jobs"),
    ]);
    kind.resource_navigation = build_resource_navigation(discovered_resources);
    kind.resource_cache.insert(
        (pods, Some("kube-system".into())),
        ResourceWatchState {
            resources: [
                "coredns-66bc5c9577-ffw2s",
                "coredns-66bc5c9577-z9gt9",
                "etcd-kind-control-plane",
                "kindnet-9qrlh",
                "kube-apiserver-kind-control-plane",
                "kube-controller-manager-kind-control-plane",
                "kube-proxy-v86gd",
                "kube-scheduler-kind-control-plane",
            ]
            .into_iter()
            .enumerate()
            .map(|(index, name)| (format!("fixture-{index}"), fixture_resource(index, name)))
            .collect(),
            is_synced: true,
            ..Default::default()
        },
    );
    UiState {
        clusters: HashMap::from([
            (1, fixture_cluster(1, "dev")),
            (2, kind),
            (3, fixture_cluster(3, "kube-local")),
        ]),
        next_cluster_key: 3,
        selected_cluster: Some(2),
        ..Default::default()
    }
}

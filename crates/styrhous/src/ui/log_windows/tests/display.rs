use super::*;
use crate::ansi::AnsiStyleSpan;
use crate::worker::PodLogStreamTarget;
use components::LogStream;
use components::test_support::distinct_role_theme;

#[test]
fn ansi_styling_is_rendered_or_left_plain_by_the_colours_toggle() {
    let theme = distinct_role_theme();
    let style = Style::new().fg_color(Some(AnsiColor::Red.into()));
    let style_spans = [AnsiStyleSpan {
        range: (0, 5),
        style,
    }];
    let spans = |render_ansi| {
        message_spans(
            "error",
            0..5,
            &MessageMarks {
                style_spans: &style_spans,
                matches: &[],
                active: None,
                selection: None,
                render_ansi,
            },
            &theme,
        )
    };

    let styled = spans(true);
    assert_eq!(styled.len(), 1);
    assert_eq!(styled[0].color.resolve(&theme), theme.ansi.red);
    assert_eq!(spans(false)[0].color.resolve(&theme), theme.code.text);
}

#[test]
fn display_toggles_update_the_shared_options() {
    let window = Rc::new(RefCell::new(log_window(&["api ready"])));
    let display_options = Rc::new(RefCell::new(LogDisplayOptions::default()));
    let window_for_ui = window.clone();
    let display_options_for_ui = display_options.clone();
    let log_store = LogStoreService::default();
    let mut close_requested = false;
    let mut harness = components::test_support::harness_builder().build_ui(move |ctx| {
        show_log_window(
            ctx,
            &mut window_for_ui.borrow_mut(),
            &mut display_options_for_ui.borrow_mut(),
            &log_store,
            &mut close_requested,
        )
    });
    components::test_support::setup_egui(&mut harness);
    // The floating toolbar sizes itself in its first frames.
    harness.run_steps(3);

    for label in [
        "Show log line numbers",
        "Show Kubernetes log timestamps",
        "Render ANSI styling",
        "Lock to bottom",
    ] {
        harness.get_by_label(label).click();
        harness.run();
    }

    assert_eq!(
        *display_options.borrow(),
        LogDisplayOptions {
            show_line_numbers: true,
            show_timestamps: true,
            render_ansi: false,
        }
    );
    assert!(
        harness.query_by_label("Show log source labels").is_none(),
        "a single source has no source column to toggle"
    );
    assert!(!window.borrow().tail.is_following());
    let pressed = |harness: &Harness<'_>, label: &str| {
        use egui_kittest::kittest::NodeT as _;
        harness.get_by_label(label).accesskit_node().toggled()
            == Some(egui::accesskit::Toggled::True)
    };
    // The toolbar toggles announce their pressed state.
    harness.run();
    for (label, expected) in [
        ("Show log line numbers", true),
        ("Show Kubernetes log timestamps", true),
        ("Render ANSI styling", false),
        ("Lock to bottom", false),
    ] {
        assert_eq!(pressed(&harness, label), expected, "{label}");
    }

    harness.get_by_label("Lock to bottom").click();
    harness.run();
    assert!(window.borrow().tail.is_following());
    harness.run();
    assert!(pressed(&harness, "Lock to bottom"));

    harness.get_by_label("Previous match").click();
    harness.run();
    assert!(
        window.borrow().tail.is_following(),
        "an unavailable match navigation must not release tail following"
    );
}

#[test]
fn source_columns_line_the_messages_of_all_sources_up() {
    let sources = vec![
        PodLogStreamTarget {
            namespace: "payments".to_owned(),
            pod_name: "api-0".to_owned(),
            container: "server".to_owned(),
            kind: ContainerKind::App,
        },
        PodLogStreamTarget {
            namespace: "payments".to_owned(),
            pod_name: "a-much-longer-worker-name-0".to_owned(),
            container: "worker".to_owned(),
            kind: ContainerKind::App,
        },
    ];
    let window = Rc::new(RefCell::new(
        PodLogWindowState::new(1, 1, sources).expect("test log window has two sources"),
    ));
    let measured = Rc::new(RefCell::new(None));
    let (window_for_ui, measured_for_ui) = (window.clone(), measured.clone());
    let mut harness = components::test_support::harness_builder().build_ui(move |ui| {
        let layout = RowLayout::new(ui, &window_for_ui.borrow(), LogDisplayOptions::default());
        let longest = components::LogLine::source_name_width(ui, "a-much-longer-worker-name-0");
        let shortest = components::LogLine::source_name_width(ui, "api-0");
        *measured_for_ui.borrow_mut() = Some((layout, longest, shortest));
    });
    components::test_support::setup_egui(&mut harness);
    harness.run_steps(2);

    let (layout, longest, shortest) = measured.borrow().expect("the layout was measured");
    let width = layout
        .source_width
        .expect("source labels are shown in an interleaved window");
    assert!(longest > shortest);
    assert_eq!(width, longest, "the column fits the longest source name");
    assert!(
        (layout.prefix_width(true)
            - layout.prefix_width(false)
            - width
            - components::design::space::S8)
            .abs()
            < 0.01,
        "the source column and its gap sit before every message"
    );
}

#[test]
fn source_labels_omit_redundant_namespace_and_container_details() {
    let api = PodLogStreamTarget {
        namespace: "payments".to_owned(),
        pod_name: "api-0".to_owned(),
        container: "app".to_owned(),
        kind: ContainerKind::App,
    };
    let sidecar = PodLogStreamTarget {
        namespace: "payments".to_owned(),
        pod_name: "api-0".to_owned(),
        container: "sidecar".to_owned(),
        kind: ContainerKind::App,
    };
    let worker = PodLogStreamTarget {
        namespace: "payments".to_owned(),
        pod_name: "worker-0".to_owned(),
        container: "worker".to_owned(),
        kind: ContainerKind::App,
    };
    let same_namespace_window =
        PodLogWindowState::new(1, 1, vec![api.clone(), sidecar.clone(), worker.clone()])
            .expect("test log window has sources");

    assert_eq!(
        same_namespace_window.source_label(Some(&api.display_name())),
        Some("api-0 · app")
    );
    assert_eq!(
        same_namespace_window.source_label(Some(&sidecar.display_name())),
        Some("api-0 · sidecar")
    );
    assert_eq!(
        same_namespace_window.source_label(Some(&worker.display_name())),
        Some("worker-0")
    );

    let operations_api = PodLogStreamTarget {
        namespace: "operations".to_owned(),
        ..api.clone()
    };
    let multiple_namespace_window =
        PodLogWindowState::new(1, 1, vec![api.clone(), operations_api.clone()])
            .expect("test log window has sources");

    assert_eq!(
        multiple_namespace_window.source_label(Some(&api.display_name())),
        Some("payments/api-0")
    );
    assert_eq!(
        multiple_namespace_window.source_label(Some(&operations_api.display_name())),
        Some("operations/api-0")
    );

    let single_source_window =
        PodLogWindowState::new(1, 1, vec![worker.clone()]).expect("test log window has a source");
    assert_eq!(
        single_source_window.source_label(Some(&worker.display_name())),
        Some("worker-0")
    );
}

#[test]
fn source_label_visibility_is_per_window() {
    let targets = vec![
        PodLogStreamTarget {
            namespace: "payments".to_owned(),
            pod_name: "api-0".to_owned(),
            container: "server".to_owned(),
            kind: ContainerKind::App,
        },
        PodLogStreamTarget {
            namespace: "payments".to_owned(),
            pod_name: "worker-0".to_owned(),
            container: "worker".to_owned(),
            kind: ContainerKind::App,
        },
    ];
    let first = Rc::new(RefCell::new(
        PodLogWindowState::new(1, 1, targets.clone()).expect("test log window has two sources"),
    ));
    let second = Rc::new(RefCell::new(
        PodLogWindowState::new(2, 1, targets).expect("test log window has two sources"),
    ));
    let first_for_ui = first.clone();
    let first_options = Rc::new(RefCell::new(LogDisplayOptions::default()));
    let first_options_for_ui = first_options.clone();
    let first_store = LogStoreService::default();
    let mut first_close_requested = false;
    let mut first_harness = components::test_support::harness_builder().build_ui(move |ctx| {
        show_log_window(
            ctx,
            &mut first_for_ui.borrow_mut(),
            &mut first_options_for_ui.borrow_mut(),
            &first_store,
            &mut first_close_requested,
        )
    });
    let second_for_ui = second.clone();
    let second_options = Rc::new(RefCell::new(LogDisplayOptions::default()));
    let second_options_for_ui = second_options.clone();
    let second_store = LogStoreService::default();
    let mut second_close_requested = false;
    let mut second_harness = components::test_support::harness_builder().build_ui(move |ctx| {
        show_log_window(
            ctx,
            &mut second_for_ui.borrow_mut(),
            &mut second_options_for_ui.borrow_mut(),
            &second_store,
            &mut second_close_requested,
        )
    });
    components::test_support::setup_egui(&mut first_harness);
    components::test_support::setup_egui(&mut second_harness);
    first_harness.run();
    second_harness.run();

    first_harness.run_steps(3);
    first_harness.get_by_label("Show log source labels").click();
    first_harness.run();

    assert!(!first.borrow().show_source_labels);
    assert!(second.borrow().show_source_labels);
}

#[test]
fn scrolling_requests_one_background_page_and_renders_it_when_loaded() {
    let service = LogStoreService::new(LogStoreConfig {
        page_size: 2,
        ..LogStoreConfig::default()
    });
    let lines = ["line 0", "line 1", "line 2", "line 3", "line 4"];
    assert!(service.append(1, lines.into_iter().map(str::to_owned).collect()));
    let _ = wait_for_store_result(&service, |result| {
        matches!(result, LogStoreResult::Updated { .. })
    });

    let mut window = log_window(&lines);
    window.page_size = 2;
    window.clear_pages();

    // The virtualized row callback can run more than once before I/O
    // finishes. It must issue one request for the missing page.
    request_page_for_display_row(&mut window, &service, 2);
    request_page_for_display_row(&mut window, &service, 2);
    let key = LogPageKey {
        generation: 0,
        filter_matches: false,
        page_start: 2,
    };
    assert_eq!(window.pending_pages, std::collections::HashSet::from([key]));

    let LogStoreResult::PageLoaded { rows, .. } = wait_for_store_result(&service, |result| {
        matches!(result, LogStoreResult::PageLoaded { page_start: 2, .. })
    }) else {
        unreachable!()
    };
    window.insert_page(key, rows);

    assert!(!window.pending_pages.contains(&key));
    assert_eq!(window.pages[&key].rows[0].text, "line 2");
    assert_eq!(window.pages[&key].rows[1].text, "line 3");
}

#[test]
fn pod_log_viewer_snapshot() {
    let mut window = log_window(&[
        "2026-08-08T15:22:17.143Z  INFO  server: listening on 0.0.0.0:8080",
        "2026-08-08T15:22:17.145Z  INFO  database: connection pool initialized",
        "2026-08-08T15:22:18.021Z  INFO  http: GET /healthz 200 2ms",
        "2026-08-08T15:22:19.403Z  INFO  http: GET /v1/widgets 200 14ms",
        "2026-08-08T15:22:21.687Z  \u{1b}[33mWARN\u{1b}[0m  cache: refreshing stale entry widgets:featured",
        "2026-08-08T15:22:22.004Z  INFO  cache: refresh complete",
        "2026-08-08T15:22:24.631Z  INFO  http: POST /v1/widgets 201 38ms",
        "2026-08-08T15:22:26.144Z  INFO  metrics: flushed 18 samples",
        "2026-08-08T15:22:29.711Z  INFO  http: GET /healthz 200 1ms",
        "2026-08-08T15:22:31.218Z  INFO  worker: processed batch of 42 jobs",
    ]);
    window.search.query = "http".to_owned();
    add_match_ranges(&mut window, false);
    snapshot_window(window, "pod_logs/pod_log_viewer_snapshot/viewer");
}

#[test]
fn previous_pod_log_viewer_snapshot() {
    let mut window = log_window(&["2026-08-08T15:22:17.143Z previous crash"]);
    window.instance = PodLogInstance::Previous;
    window.status = PodLogStatus::Finished;
    snapshot_window(
        window,
        "pod_logs/previous_pod_log_viewer_snapshot/previous_viewer",
    );
}

#[test]
fn unavailable_previous_pod_log_viewer_snapshot() {
    let mut window = log_window(&[]);
    window.instance = PodLogInstance::Previous;
    window.status = PodLogStatus::Failed(
        "No selected container has retained logs from its previous start".into(),
    );
    snapshot_window(
        window,
        "pod_logs/unavailable_previous_pod_log_viewer_snapshot/previous_unavailable",
    );
}

#[test]
fn interleaved_pod_log_viewer_snapshot() {
    let api = PodLogStreamTarget {
        namespace: "payments".to_owned(),
        pod_name: "api-0".to_owned(),
        container: "server".to_owned(),
        kind: ContainerKind::App,
    };
    let worker = PodLogStreamTarget {
        namespace: "payments".to_owned(),
        pod_name: "worker-0".to_owned(),
        container: "worker".to_owned(),
        kind: ContainerKind::App,
    };
    let mut window = PodLogWindowState::new(1, 1, vec![api.clone(), worker.clone()])
        .expect("test log window has two sources");
    window.total_lines = 3;
    window.initial_page_loaded = true;
    window.store_opened = true;
    window.status = PodLogStatus::Following;
    let page_key = LogPageKey {
        generation: 0,
        filter_matches: false,
        page_start: 0,
    };
    window.insert_page(
        page_key,
        [
            ("2026-08-08T15:22:17.143Z server ready", api.display_name()),
            (
                "2026-08-08T15:22:17.145Z job accepted",
                worker.display_name(),
            ),
            (
                "application-provided timestamp: 15:22:18",
                api.display_name(),
            ),
        ]
        .into_iter()
        .enumerate()
        .map(|(line_index, (text, source))| {
            let parsed = crate::ansi::parse_kubernetes_log_line(text);
            LogPageRow {
                display_row: line_index,
                line_index,
                timestamp: parsed.timestamp,
                source: Some(source),
                text: parsed.line.text,
                style_spans: parsed.line.style_spans,
                match_ranges: Vec::new(),
            }
        })
        .collect(),
    );
    window
        .source_failures
        .insert(worker, "container is waiting to start".to_owned());

    snapshot_window(
        window,
        "pod_logs/interleaved_pod_log_viewer_snapshot/interleaved_viewer",
    );
}

#[test]
fn pod_log_reconnecting_source_snapshot() {
    let mut window = log_window(&[
        "2026-08-08T15:22:17.143Z server ready",
        "2026-08-08T15:22:18.004Z waiting for requests",
    ]);
    let target = window.targets[0].clone();
    window
        .source_reconnects
        .insert(target, "connection reset by peer".to_owned());

    snapshot_window(
        window,
        "pod_logs/reconnecting_pod_log_viewer_snapshot/reconnecting_viewer",
    );
}

#[test]
fn pod_log_viewer_wide_selected_fragment_snapshot() {
    let line = format!(
        "INFO  {}",
        (0..512)
            .map(|index| format!("column-{index:04} "))
            .collect::<String>()
    );
    let mut window = log_window(&[&line]);
    let text = &window.pages[&LogPageKey {
        generation: 0,
        filter_matches: false,
        page_start: 0,
    }]
        .rows[0]
        .text;
    let selected_start = text
        .find("column-0010")
        .expect("selection marker is present");
    let selected_end = text
        .find("column-0014")
        .expect("selection end marker is present")
        + "column-0014".len();
    window.selection = Some(LogTextSelection {
        anchor: LogTextPosition {
            display_row: 0,
            byte_offset: selected_start,
        },
        focus: LogTextPosition {
            display_row: 0,
            byte_offset: selected_end,
        },
    });

    snapshot_window_after_horizontal_scroll(
        window,
        "pod_logs/pod_log_viewer_wide_selected_fragment_snapshot/wide_selected_fragment",
        1_000.0,
    );
}

#[test]
fn pod_log_viewer_wide_multiline_selection_after_scroll_snapshot() {
    let lines = (0..3)
        .map(|row| {
            format!(
                "INFO row-{row}  {}",
                (0..512)
                    .map(|column| format!("column-{column:04} "))
                    .collect::<String>()
            )
        })
        .collect::<Vec<_>>();
    let line_refs = lines.iter().map(String::as_str).collect::<Vec<_>>();
    let mut window = log_window(&line_refs);
    let page = &window.pages[&LogPageKey {
        generation: 0,
        filter_matches: false,
        page_start: 0,
    }];
    let start = page.rows[0]
        .text
        .find("column-0010")
        .expect("selection start marker is present");
    let end = page.rows[2]
        .text
        .find("column-0014")
        .expect("selection end marker is present")
        + "column-0014".len();
    window.selection = Some(LogTextSelection {
        anchor: LogTextPosition {
            display_row: 0,
            byte_offset: start,
        },
        focus: LogTextPosition {
            display_row: 2,
            byte_offset: end,
        },
    });

    snapshot_window_after_horizontal_scroll(
        window,
        "pod_logs/pod_log_viewer_wide_multiline_selection_after_scroll_snapshot/wide_multiline_selection_after_scroll",
        1_000.0,
    );
}

#[test]
fn pod_log_viewer_utf8_grapheme_selection_snapshot() {
    let line = "INFO  café e\u{301} 日本語 👩‍💻 family: 👨‍👩‍👧‍👦  ".repeat(12);
    let mut window = log_window(&[&line]);
    let text = &window.pages[&LogPageKey {
        generation: 0,
        filter_matches: false,
        page_start: 0,
    }]
        .rows[0]
        .text;
    let selected_start = text
        .find("e\u{301}")
        .expect("combining sequence is present");
    let selected_end = selected_start + "e\u{301} 日本語 👩‍💻".len();
    window.selection = Some(LogTextSelection {
        anchor: LogTextPosition {
            display_row: 0,
            byte_offset: selected_start,
        },
        focus: LogTextPosition {
            display_row: 0,
            byte_offset: selected_end,
        },
    });

    snapshot_window_with_missing_glyphs(
        window,
        "pod_logs/pod_log_viewer_utf8_grapheme_selection_snapshot/utf8_grapheme_selection",
    );
}

#[test]
fn pod_log_viewer_loading_placeholder_snapshot() {
    let mut window = log_window(&[]);
    window.total_lines = 100;
    window.initial_page_loaded = false;
    snapshot_initial_spool_window(
        window,
        "pod_logs/pod_log_viewer_loading_placeholder_snapshot/loading_placeholder",
        LogDisplayOptions {
            show_line_numbers: true,
            ..LogDisplayOptions::default()
        },
    );
}

#[test]
fn pod_log_viewer_renders_live_tail_rows_while_disk_page_catches_up_snapshot() {
    let mut window = log_window(&[]);
    window.total_lines = 1;
    window.initial_page_loaded = false;
    window.backfill_lines = Some(12_345);
    window.live_rows.insert(
        0,
        LogPageRow {
            display_row: 0,
            line_index: 0,
            timestamp: None,
            source: None,
            text: "live row arrives without a placeholder".into(),
            style_spans: Vec::new(),
            match_ranges: Vec::new(),
        },
    );
    assert!(!initial_spool_is_pending(&window));
    snapshot_window(
        window,
        "pod_logs/pod_log_viewer_renders_live_tail_rows_while_disk_page_catches_up_snapshot/live_tail_rows_while_disk_page_catches_up",
    );
}

#[test]
fn command_f_focuses_log_search_input() {
    let window = Rc::new(RefCell::new(log_window(&["one line"])));
    let window_for_ui = window.clone();
    let display_options = Rc::new(RefCell::new(LogDisplayOptions::default()));
    let display_options_for_ui = display_options.clone();
    let log_store = LogStoreService::default();
    let mut close_requested = false;
    let mut harness = components::test_support::harness_builder().build_ui(move |ctx| {
        show_log_window(
            ctx,
            &mut window_for_ui.borrow_mut(),
            &mut display_options_for_ui.borrow_mut(),
            &log_store,
            &mut close_requested,
        );
    });
    components::test_support::setup_egui(&mut harness);
    harness.run_steps(2);
    harness.key_press_modifiers(egui::Modifiers::COMMAND, egui::Key::F);
    harness.step();
    harness.event(egui::Event::Text("find me".into()));
    harness.step();

    assert_eq!(window.borrow().search.query, "find me");
}

#[test]
fn status_label_compacts_history_spool_progress() {
    let mut window = log_window(&[]);
    window.backfill_lines = Some(12_345);
    assert_eq!(status_label(&window), "Following · backfill 12.3k");
    window.backfill_lines = Some(1_250_000);
    assert_eq!(status_label(&window), "Following · backfill 1.2M");
}

#[test]
fn the_status_pill_follows_the_stream_and_keeps_error_detail_for_its_tooltip() {
    let mut window = log_window(&[]);
    assert_eq!(log_stream(&window), LogStream::Following);
    window.status = PodLogStatus::Failed("connection reset".into());
    assert_eq!(
        log_stream(&window),
        LogStream::Custom("Stream failed".into(), Tone::Danger)
    );
    assert_eq!(status_label(&window), "Stream failed: connection reset");
    assert_eq!(
        status_details(&window).as_deref(),
        Some("Stream failed: connection reset")
    );
    window.instance = PodLogInstance::Previous;
    assert_eq!(
        log_stream(&window),
        LogStream::Custom("Previous logs unavailable".into(), Tone::Danger)
    );
    window.status = PodLogStatus::Loading;
    assert_eq!(
        log_stream(&window),
        LogStream::Working("Loading previous logs…".into())
    );
}

#[test]
fn the_status_pill_counts_the_reconnecting_sources() {
    let mut window = log_window(&[]);
    window
        .source_reconnects
        .insert(window.targets[0].clone(), "connection reset".into());

    assert_eq!(status_label(&window), "Reconnecting…");
    assert_eq!(
        log_stream(&window),
        LogStream::Reconnecting { down: 1, total: 1 }
    );
    assert_eq!(log_stream(&window).pill().1, Tone::Warning);
}

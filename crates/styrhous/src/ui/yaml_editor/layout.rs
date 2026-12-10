use super::*;

pub(super) fn yaml_editor_layout_job(
    ui: &egui::Ui,
    cache: &mut YamlEditorHighlightCache,
    yaml: &str,
    search_query: &str,
    search_regex_mode: bool,
    active_match: Option<&Range<usize>>,
) -> egui::text::LayoutJob {
    let key = YamlEditorHighlightCacheKey::new(
        components::design::theme::generation(ui.ctx()),
        search_query,
        search_regex_mode,
        active_match,
    );
    if let Some(job) = cache.layout_job(&key, yaml) {
        return (*job).clone();
    }

    let theme = ui.tokens();
    let mut job = yaml_layout_job(yaml, &type_scale::MONO.font_id(ui.ctx()), &theme);
    if let Ok(matches) = find_matches(yaml, search_query, search_regex_mode) {
        apply_search_highlights(&mut job, &matches, active_match, &theme);
    }
    cache.store(key, job.clone());
    job
}

pub(super) fn line_number_layout_job(
    ctx: &egui::Context,
    line_count: usize,
    diagnostics: &[YamlDiagnostic],
    theme: &Theme,
) -> egui::text::LayoutJob {
    let diagnostic_lines: HashSet<_> = diagnostics
        .iter()
        .filter_map(|diagnostic| diagnostic.line)
        .collect();
    let format = |color| egui::text::TextFormat {
        line_height: Some(type_scale::MONO.line_height()),
        ..egui::text::TextFormat::simple(type_scale::MONO.font_id(ctx), color)
    };
    let normal_format = format(theme.code.gutter);
    let diagnostic_format = format(theme.code.error);
    let mut job = egui::text::LayoutJob::default();
    for line in 1..=line_count {
        let format = if diagnostic_lines.contains(&line) {
            &diagnostic_format
        } else {
            &normal_format
        };
        job.append(&line.to_string(), 0.0, format.clone());
        if line < line_count {
            job.append("\n", 0.0, format.clone());
        }
    }
    job
}

pub(super) fn show_diagnostic_underlines(
    ui: &mut egui::Ui,
    editor_id: u64,
    galley: &egui::Galley,
    galley_pos: egui::Pos2,
    diagnostics: &[YamlDiagnostic],
) {
    let theme = ui.tokens();
    for (diagnostic_index, diagnostic) in diagnostics.iter().enumerate() {
        let Some(range) = &diagnostic.range else {
            continue;
        };
        for (segment_index, rect) in diagnostic_rects(galley, galley_pos, range)
            .into_iter()
            .enumerate()
        {
            let response = ui.interact(
                rect.expand2(egui::vec2(0.0, 3.0)),
                egui::Id::unique((
                    "yaml-editor-diagnostic",
                    editor_id,
                    diagnostic_index,
                    segment_index,
                )),
                egui::Sense::hover(),
            );
            response.widget_info(|| {
                egui::WidgetInfo::labeled(
                    egui::accesskit::Role::Label,
                    true,
                    format!("Validation error: {}", diagnostic.message),
                )
            });
            show_diagnostic_tooltip(ui, &response, &diagnostic.message);
            let metrics = type_scale::MONO.face().metrics;
            let baseline = rect.top() + type_scale::MONO.size() * metrics.ascent;
            components::code_surface::paint_squiggle(
                ui.painter(),
                rect.left()..=rect.right(),
                baseline,
                theme.code.error,
            );
        }
    }
}

pub(super) fn apply_search_highlights(
    layout_job: &mut egui::text::LayoutJob,
    matches: &[Range<usize>],
    active_match: Option<&Range<usize>>,
    theme: &Theme,
) {
    if matches.is_empty() {
        return;
    }
    let sections = std::mem::take(&mut layout_job.sections);
    for section in sections {
        let section_start = section.byte_range.start.0;
        let section_end = section.byte_range.end.0;
        let mut boundaries = vec![section_start, section_end];
        boundaries.extend(matches.iter().flat_map(|range| {
            [
                range.start.clamp(section_start, section_end),
                range.end.clamp(section_start, section_end),
            ]
        }));
        boundaries.sort_unstable();
        boundaries.dedup();

        for (index, pair) in boundaries.windows(2).enumerate() {
            let start = pair[0];
            let end = pair[1];
            if start == end {
                continue;
            }
            let mut format = section.format.clone();
            if let Some(matched) = matches
                .iter()
                .find(|range| range.start <= start && end <= range.end)
            {
                let (background, color) = if active_match == Some(matched) {
                    (theme.code.match_active_bg, theme.code.match_active_text)
                } else {
                    (theme.code.match_bg, theme.code.match_text)
                };
                format.background = background;
                format.color = color;
            }
            layout_job.sections.push(egui::text::LayoutSection {
                leading_space: if index == 0 {
                    section.leading_space
                } else {
                    0.0
                },
                wrap_indent: section.wrap_indent,
                byte_range: egui::text::ByteIndex(start)..egui::text::ByteIndex(end),
                format,
            });
        }
    }
}

pub(super) fn source_range_for_bytes(text: &str, range: Range<usize>) -> SourceRange {
    SourceRange {
        start: text[..range.start].chars().count(),
        end: text[..range.end].chars().count(),
    }
}

pub(super) fn diagnostic_rects(
    galley: &egui::Galley,
    galley_pos: egui::Pos2,
    range: &SourceRange,
) -> Vec<egui::Rect> {
    let mut character_index = 0;
    let mut rects = Vec::new();
    for row in &galley.rows {
        let row_character_count: usize = row.char_count_including_newline().into();
        let row_end = character_index + row_character_count;
        let first = range.start.max(character_index);
        let last = range.end.min(row_end);
        let row_text_length: usize = row.char_count_excluding_newline().into();
        if first < last && first - character_index < row_text_length {
            let start_column = first - character_index;
            let end_column = (last - character_index).min(row_text_length);
            let end_column = end_column.max((start_column + 1).min(row_text_length));
            let row_rect = row.rect().translate(galley_pos.to_vec2());
            rects.push(egui::Rect::from_min_max(
                egui::pos2(
                    row_rect.left() + row.x_offset(egui::text::CharIndex(start_column)),
                    row_rect.top(),
                ),
                egui::pos2(
                    row_rect.left() + row.x_offset(egui::text::CharIndex(end_column)),
                    row_rect.bottom(),
                ),
            ));
        }
        character_index = row_end;
    }
    rects
}

pub(super) fn yaml_editor_text_edit_id(editor_id: u64) -> egui::Id {
    egui::Id::unique(("yaml-editor-text", editor_id))
}

/// How long the pointer rests on a diagnostic before its tooltip shows.
const DIAGNOSTIC_TOOLTIP_DELAY: f32 = 0.3;

/// The diagnostic tooltip below the range under the pointer, once the
/// pointer has rested on it for [`DIAGNOSTIC_TOOLTIP_DELAY`].
fn show_diagnostic_tooltip(ui: &egui::Ui, response: &egui::Response, message: &str) {
    if !response.hovered() {
        return;
    }
    let rested = ui.input(|input| input.pointer.time_since_last_movement());
    if rested < DIAGNOSTIC_TOOLTIP_DELAY {
        ui.ctx()
            .request_repaint_after_secs(DIAGNOSTIC_TOOLTIP_DELAY - rested);
        return;
    }
    egui::Area::new(response.id.with("tooltip"))
        .order(egui::Order::Tooltip)
        .fixed_pos(response.rect.left_bottom() + egui::vec2(0.0, size::POPOVER_GAP))
        .interactable(false)
        .show(ui.ctx(), |ui| {
            components::tooltip::show_inline(
                ui,
                components::tooltip::TooltipContent::Text(message),
            );
        });
}

/// The line numbers in a column `gutter` points wide: right-aligned, `size::CODE_GUTTER_PADDING`
/// before the code, with the numbers of lines that have problems in the error colour.
pub(super) fn show_line_numbers(
    ui: &mut egui::Ui,
    line_count: usize,
    diagnostics: &[YamlDiagnostic],
    theme: &Theme,
    gutter: f32,
) {
    let mut job = line_number_layout_job(ui.ctx(), line_count, diagnostics, theme);
    job.halign = egui::Align::RIGHT;
    let numbers = gutter - size::CODE_GUTTER_PADDING;
    ui.allocate_ui_with_layout(
        egui::vec2(numbers, 0.0),
        egui::Layout::top_down(egui::Align::Max),
        |ui| {
            ui.set_width(numbers);
            ui.add(egui::Label::new(job).selectable(false));
        },
    );
    ui.add_space(size::CODE_GUTTER_PADDING);
}

use super::*;

/// Get a unique identifier for a resource
pub(crate) fn get_resource_uid<T: Resource>(obj: &T) -> String {
    let metadata = obj.meta();
    metadata.uid.clone().unwrap_or_else(|| {
        format!(
            "{}/{}",
            metadata.namespace.as_deref().unwrap_or(""),
            metadata.name.as_deref().unwrap_or("")
        )
    })
}

pub(crate) fn resource_owners(metadata: &ObjectMeta) -> Vec<ResourceOwner> {
    metadata
        .owner_references
        .as_deref()
        .unwrap_or_default()
        .iter()
        .map(|owner| ResourceOwner {
            api_version: owner.api_version.clone(),
            kind: owner.kind.clone(),
            name: owner.name.clone(),
            uid: owner.uid.clone(),
            controller: owner.controller == Some(true),
        })
        .collect()
}

pub(crate) fn controller_owner(metadata: &ObjectMeta) -> Option<ResourceOwner> {
    resource_owners(metadata)
        .into_iter()
        .find(|owner| owner.controller)
}

/// Extract a MinimalResource from a DynamicObject
pub(crate) fn extract_minimal_resource(
    obj: &DynamicObject,
    custom_columns: &[CustomResourceColumn],
) -> MinimalResource {
    let metadata = &obj.metadata;
    let uid = get_resource_uid(obj);

    // Parse creation timestamp
    let creation_timestamp = crate::minimal_resource::creation_time(metadata);

    MinimalResource {
        uid,
        name: metadata.name.clone().unwrap_or_default(),
        namespace: metadata.namespace.clone(),
        creation_timestamp,
        controller_owner: controller_owner(metadata),
        labels: metadata.labels.clone().unwrap_or_default(),
        annotations: metadata.annotations.clone().unwrap_or_default(),
        cells: extract_custom_cells(&obj.data, custom_columns),
        log_containers: Vec::new(),
    }
    .with_lifecycle_metadata(
        metadata.deletion_timestamp.is_some(),
        metadata.finalizers.clone().unwrap_or_default(),
    )
}

pub(crate) fn extract_custom_cells(
    data: &k8s_openapi::serde_json::Value,
    columns: &[CustomResourceColumn],
) -> BTreeMap<String, CellValue> {
    use jsonpath_rust::JsonPath;

    columns
        .iter()
        .filter_map(|column| {
            let values = data.query(&rfc9535_path(&column.json_path)).ok()?;
            custom_cell_value(column, &values).map(|cell| (column.id.clone(), cell))
        })
        .collect()
}

/// Rewrite a printer column's kubectl JSONPath (`.status.ready-replicas`,
/// `.metadata.annotations.example\.com/team`, `{.spec}`, `$.spec`) as the RFC
/// 9535 query jsonpath-rust parses: rooted at `$`, with every member name the
/// RFC's dot shorthand cannot spell (one with `-`, `/`, an escaped `.`, a
/// leading digit) in bracket notation. Bracket segments pass through as they
/// are; RFC 9535 also reads kubectl's `[?(@.type=="Ready")]` filters.
pub(crate) fn rfc9535_path(path: &str) -> String {
    let path = path.trim();
    let path = path
        .strip_prefix('{')
        .and_then(|path| path.strip_suffix('}'))
        .unwrap_or(path);
    let path = path.strip_prefix('$').unwrap_or(path);
    let mut query = String::from("$");
    let mut chars = path.chars().peekable();
    if chars.peek().is_some_and(|c| !matches!(c, '.' | '[')) {
        push_member(&mut query, &mut chars, false);
    }
    while let Some(c) = chars.next() {
        match c {
            '.' => {
                let descendant = chars.next_if_eq(&'.').is_some();
                push_member(&mut query, &mut chars, descendant);
            }
            '[' => push_bracket(&mut query, &mut chars),
            other => query.push(other),
        }
    }
    query
}

/// Read one member name (up to the next unescaped `.` or `[`) and append it.
fn push_member(
    query: &mut String,
    chars: &mut std::iter::Peekable<std::str::Chars<'_>>,
    descendant: bool,
) {
    let mut name = String::new();
    while let Some(c) = chars.next_if(|c| !matches!(c, '.' | '[')) {
        name.push(if c == '\\' {
            chars.next().unwrap_or(c)
        } else {
            c
        });
    }
    let is_shorthand = name == "*"
        || name.chars().enumerate().all(|(index, c)| {
            c == '_'
                || !c.is_ascii()
                || c.is_ascii_alphabetic()
                || (index > 0 && c.is_ascii_digit())
        });
    // `..` stays in front of either form; a lone `.` belongs to the shorthand.
    if descendant {
        query.push_str("..");
    }
    if name.is_empty() {
        return;
    }
    if is_shorthand {
        if !descendant {
            query.push('.');
        }
        query.push_str(&name);
    } else {
        let escaped = name.replace('\\', "\\\\").replace('\'', "\\'");
        query.push_str(&format!("['{escaped}']"));
    }
}

/// Copy a bracket segment through its matching `]`, skipping quoted text.
fn push_bracket(query: &mut String, chars: &mut std::iter::Peekable<std::str::Chars<'_>>) {
    query.push('[');
    let mut depth = 1;
    let mut quote = None;
    while let Some(c) = chars.next() {
        query.push(c);
        match quote {
            Some(_) if c == '\\' => query.extend(chars.next()),
            Some(open) if c == open => quote = None,
            Some(_) => {}
            None => match c {
                '\'' | '"' => quote = Some(c),
                '[' => depth += 1,
                ']' => {
                    depth -= 1;
                    if depth == 0 {
                        return;
                    }
                }
                _ => {}
            },
        }
    }
}

pub(crate) fn custom_cell_value(
    column: &CustomResourceColumn,
    values: &[&k8s_openapi::serde_json::Value],
) -> Option<CellValue> {
    let value = values.first()?;
    if values.len() == 1 {
        if matches!(column.type_.as_str(), "integer" | "number")
            && let Some(number) = value.as_i64()
        {
            return Some(CellValue::Number(number));
        }
        if matches!(column.type_.as_str(), "date" | "date-time")
            && let Some(value) = value.as_str().and_then(parse_timestamp)
        {
            return Some(CellValue::Timestamp(value));
        }
        return json_value_to_text(value).map(CellValue::Text);
    }

    let values = values
        .iter()
        .copied()
        .filter_map(json_value_to_text)
        .collect();
    Some(CellValue::List(values))
}

pub(crate) fn parse_timestamp(value: &str) -> Option<OffsetDateTime> {
    OffsetDateTime::parse(value, &time::format_description::well_known::Rfc3339).ok()
}

pub(crate) fn json_value_to_text(value: &k8s_openapi::serde_json::Value) -> Option<String> {
    match value {
        k8s_openapi::serde_json::Value::Null => None,
        k8s_openapi::serde_json::Value::String(value) => Some(value.clone()),
        k8s_openapi::serde_json::Value::Bool(value) => Some(value.to_string()),
        k8s_openapi::serde_json::Value::Number(value) => Some(value.to_string()),
        other => Some(other.to_string()),
    }
}

/**
 * @file CSS grammar for tree-sitter
 * @author Max Brunsfeld <maxbrunsfeld@gmail.com>
 * @author Amaan Qureshi <contact@amaanq.com>
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

export default grammar({
  name: 'css',

  extras: $ => [
    /\s/,
    $.comment,
    $.js_comment,
  ],

  externals: $ => [
    $._descendant_operator,
    $._pseudo_class_selector_colon,
    $._url_name,
    $._custom_property_name,
    $.__error_recovery,
  ],

  inline: $ => [
    $._top_level_item,
    $._block_item,
  ],

  conflicts: $ => [
    [$._value, $._range_number],
  ],

  rules: {
    stylesheet: $ => repeat($._top_level_item),

    _top_level_item: $ => choice(
      $.declaration,
      $.rule_set,
      $.import_statement,
      $.media_statement,
      $.charset_statement,
      $.namespace_statement,
      $.keyframes_statement,
      $.supports_statement,
      $.scope_statement,
      $.container_statement,
      $.at_rule,
    ),

    // Statements

    import_statement: $ => prec(1, seq(
      '@import',
      $._value,
      optional(choice(
        alias('layer', $.keyword_query),
        alias($._import_layer, $.call_expression),
      )),
      optional($.supports_query),
      sep(',', $._query),
      ';',
    )),

    _import_layer: $ => seq(
      alias('layer', $.function_name),
      $.arguments,
    ),

    supports_query: $ => seq(
      alias('supports', $.function_name),
      token.immediate('('),
      choice($._feature, $._query),
      ')',
    ),

    media_statement: $ => seq(
      '@media',
      sep(',', $._query),
      $.block,
    ),

    charset_statement: $ => seq(
      '@charset',
      $._value,
      ';',
    ),

    namespace_statement: $ => seq(
      '@namespace',
      optional(alias($.identifier, $.namespace_name)),
      choice($.string_value, $.call_expression, alias($._url, $.call_expression)),
      ';',
    ),

    keyframes_statement: $ => seq(
      choice(
        '@keyframes',
        alias(/@[-a-z]+keyframes/, $.at_keyword),
      ),
      choice(alias(choice($.identifier, $._escaped_identifier), $.keyframes_name), $.string_value),
      $.keyframe_block_list,
    ),

    keyframe_block_list: $ => seq(
      '{',
      repeat($.keyframe_block),
      '}',
    ),

    keyframe_block: $ => seq(
      sep1(',', choice($.from, $.to, $._keyframe_percentage)),
      $.block,
    ),

    _keyframe_percentage: $ => seq(
      optional(alias($.identifier, $.plain_value)),
      choice($.integer_value, $.float_value),
    ),

    from: _ => token(prec(1, /[fF][rR][oO][mM]/)),
    to: _ => alias(token(prec(1, /[tT][oO]/)), 'to'),

    supports_statement: $ => seq(
      '@supports',
      $._query,
      $.block,
    ),

    scope_statement: $ => seq(
      '@scope',
      optional(seq('(', sep1(',', $._selector), ')')),
      optional(seq('to', '(', sep1(',', $._selector), ')')),
      $.block,
    ),

    container_statement: $ => seq(
      '@container',
      sep1(',', $._container_condition),
      $.block,
    ),

    _container_condition: $ => choice(
      prec(1, alias($.identifier, $.container_name)),
      seq(optional(alias($.identifier, $.container_name)), $._query),
    ),

    postcss_statement: $ => prec(-1, seq(
      $.at_keyword,
      repeat(choice($._value, $._dotted_value, $.important_value)),
      ';',
    )),

    at_rule: $ => seq(
      $.at_keyword,
      sep(',', repeat1(choice($._at_rule_query, $.string_value))),
      choice(';', $.block),
    ),

    // In a block, several words belong to a `postcss_statement`.
    _nested_at_rule: $ => seq(
      $.at_keyword,
      sep(',', $._at_rule_query),
      choice(';', $.block),
    ),

    _at_rule_query: $ => choice(
      $._query,
      alias($._dotted_name, $.keyword_query),
      $.page_selector,
    ),

    _dotted_name: _ => /-?[a-zA-Z_\u{A0}-\u{10FFFF}][a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*(\.-?[a-zA-Z_\u{A0}-\u{10FFFF}][a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*)+/u,

    _dotted_value: $ => prec(-1, alias(choice($._dotted_name, $.page_selector), $.plain_value)),

    page_selector: _ => /(-?[a-zA-Z_\u{A0}-\u{10FFFF}][a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*)?(:([lL][eE][fF][tT]|[rR][iI][gG][hH][tT]|[fF][iI][rR][sS][tT]|[bB][lL][aA][nN][kK]))+/u,

    // Rule sets

    rule_set: $ => seq(
      $.selectors,
      $.block,
    ),

    selectors: $ => sep1(',', $._selector),

    block: $ => seq(
      '{',
      repeat($._block_item),
      optional(alias($.last_declaration, $.declaration)),
      '}',
    ),

    _block_item: $ => choice(
      $.declaration,
      $.rule_set,
      $.import_statement,
      $.media_statement,
      $.charset_statement,
      $.namespace_statement,
      $.keyframes_statement,
      $.supports_statement,
      $.scope_statement,
      $.container_statement,
      $.postcss_statement,
      alias($._nested_at_rule, $.at_rule),
      ';',
    ),

    // Selectors

    _selector: $ => choice(
      $.universal_selector,
      alias(choice($.identifier, $._escaped_identifier), $.tag_name),
      $.class_selector,
      $.nesting_selector,
      $.pseudo_class_selector,
      $.pseudo_element_selector,
      $.id_selector,
      $.attribute_selector,
      $.string_value,
      $.child_selector,
      $.descendant_selector,
      $.sibling_selector,
      $.adjacent_sibling_selector,
      $.namespace_selector,
      $._nesting_type_selector,
      $._nesting_suffix_selector,
    ),

    nesting_selector: _ => '&',

    // `a&`
    _nesting_suffix_selector: $ => prec(1, seq(
      $._selector,
      alias(token.immediate('&'), $.nesting_selector),
    )),

    _nesting_type_selector: $ => seq(
      $.nesting_selector,
      alias(token.immediate(/(--|-?[a-zA-Z_\u{A0}-\u{10FFFF}])[a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*/u), $.tag_name),
    ),

    universal_selector: _ => '*',

    class_selector: $ => prec(1, seq(
      optional($._selector),
      '.',
      $.class_name,
    )),

    pseudo_class_selector: $ => seq(
      optional($._selector),
      alias($._pseudo_class_selector_colon, ':'),
      choice(
        // Either a specific pseudo-class that can only accept a selector…
        seq(
          alias(
            choice('has', 'not', 'is', 'where', 'host', 'host-context'),
            $.class_name,
          ),
          alias($.pseudo_class_with_selector_arguments, $.arguments),
        ),

        // …or an `nth-child` or `nth-last-child` selector (which can
        // optionally accept a selector)…
        $._nth_child_pseudo_class_selector,

        // …or any other pseudo-class (for which we'll allow a more diverse set
        // of arguments).
        seq(
          $.class_name,
          optional(alias($.pseudo_class_arguments, $.arguments)),
        ),

        // …or a standalone `host` pseudo-class (as `:host` doesn't require arguments).
        alias('host', $.class_name),
      ),
    ),

    // Only `nth-child`/`nth-last-child`, not `nth-of-type`/`nth-last-of-type`,
    // allows an optional filtering selector as a parameter.
    _nth_child_pseudo_class_selector: $ => seq(
      alias(
        choice('nth-child', 'nth-last-child'),
        $.class_name,
      ),
      alias($.pseudo_class_nth_child_arguments, $.arguments),
    ),

    pseudo_element_selector: $ => seq(
      optional($._selector),
      '::',
      alias($.identifier, $.tag_name),
      optional(alias($.pseudo_element_arguments, $.arguments)),
    ),

    id_selector: $ => seq(
      optional($._selector),
      '#',
      alias(choice($.identifier, $._escaped_identifier), $.id_name),
    ),

    attribute_selector: $ => seq(
      optional($._selector),
      token(prec(1, '[')),
      alias(choice($.identifier, $._escaped_identifier, $.namespace_selector), $.attribute_name),
      optional(seq(
        choice('=', '~=', '^=', '|=', '*=', '$='),
        $._value,
        optional($.attribute_flag),
      )),
      ']',
    ),

    attribute_flag: _ => choice('i', 'I', 's', 'S'),

    child_selector: $ => prec.left(seq(optional($._selector), '>', $._selector)),

    descendant_selector: $ => prec.left(seq($._selector, $._descendant_operator, $._selector)),

    sibling_selector: $ => prec.left(seq(optional($._selector), '~', $._selector)),

    adjacent_sibling_selector: $ => prec.left(seq(optional($._selector), '+', $._selector)),

    namespace_selector: $ => prec.left(seq(optional($._selector), '|', $._selector)),

    pseudo_class_arguments: $ => seq(
      token.immediate('('),
      sep(',', choice($._selector, repeat1($._selector_value))),
      ')',
    ),

    // No `plain_value`: it can have a colon in it, as in `a:not`.
    _selector_value: $ => prec(-1, choice(
      alias($.identifier, $.plain_value),
      $.integer_value,
      $.float_value,
      $.string_value,
      $.call_expression,
      alias($._url, $.call_expression),
      alias($._nth_argument, $.plain_value),
    )),

    // Not a lone `n`, which is a type selector here.
    _nth_argument: _ => /[+-]?\d+[nN](\s*[+-]\s*\d+)?|[+-]?[nN]\s*[+-]\s*\d+/,

    pseudo_class_with_selector_arguments: $ => seq(
      token.immediate('('),
      sep(',', $._selector),
      ')',
    ),

    pseudo_class_nth_child_arguments: $ => prec(-1, seq(
      token.immediate('('),
      choice(
        alias(/[eE][vV][eE][nN]/, $.plain_value),
        alias(/[oO][dD][dD]/, $.plain_value),
        $.integer_value,
        alias($._nth_functional_notation, $.plain_value),
      ),
      optional(
        seq(
          'of',
          sep1(',', $._selector),
        ),
      ),
      ')',
    )),

    // An+B notation for `nth-child`/`nth-last-child`.
    _nth_functional_notation: _ => /[+-]?\d*[nN](\s*[+-]\s*\d+)?/,

    pseudo_element_arguments: $ => seq(
      token.immediate('('),
      sep(',', choice($._selector, repeat1($._value))),
      ')',
    ),

    // Declarations

    declaration: $ => choice(
      seq(
        alias(choice($.identifier, $._escaped_identifier), $.property_name),
        ':',
        $._value,
        repeat(seq(
          optional(','),
          $._value,
        )),
        optional($.important),
        ';',
      ),
      seq($._custom_property, ';'),
    ),

    last_declaration: $ => prec(1, choice(
      seq(
        alias(choice($.identifier, $._escaped_identifier), $.property_name),
        ':',
        $._value,
        repeat(seq(
          optional(','),
          $._value,
        )),
        optional($.important),
      ),
      $._custom_property,
    )),

    _custom_property: $ => seq(
      alias($._custom_property_name, $.property_name),
      ':',
      repeat(choice(
        $._value,
        $.at_keyword,
        $.block,
        ',',
        $._custom_property_punctuation,
      )),
    ),

    _custom_property_punctuation: _ => /[:.&|~^?$<>]|=>?/,

    important: _ => /![ \t\r\n\f]*[iI][mM][pP][oO][rR][tT][aA][nN][tT]/,

    // Media queries

    _query: $ => choice(
      alias($.identifier, $.keyword_query),
      $.feature_query,
      $.range_query,
      $.binary_query,
      $.unary_query,
      $.selector_query,
      $.style_query,
      alias(choice('style', 'scroll-state', 'supports', 'media'), $.keyword_query),
      $.media_query,
      $.supports_query,
      $.call_expression,
      alias($._url, $.call_expression),
      $.parenthesized_query,
    ),

    feature_query: $ => seq(
      '(',
      $._feature,
      ')',
    ),

    _feature: $ => seq(
      alias($.identifier, $.feature_name),
      ':',
      sep1(',', repeat1($._value)),
    ),

    style_query: $ => seq(
      alias(choice('style', 'scroll-state'), $.function_name),
      token.immediate('('),
      choice($._feature, $._range, $._query),
      ')',
    ),

    // `(width >= 600px)` or `(400px <= width <= 700px)`
    range_query: $ => seq(
      '(',
      $._range,
      ')',
    ),

    _range: $ => seq(
      $._range_operand,
      $._range_operator,
      $._range_operand,
      optional(seq($._range_operator, $._range_operand)),
    ),

    _range_operator: _ => choice('<', '<=', '>', '>=', '='),

    _range_operand: $ => choice(
      alias($.identifier, $.feature_name),
      $._range_number,
      $.call_expression,
      alias($._ratio, $.binary_expression),
    ),

    _range_number: $ => prec(-1, choice($.integer_value, $.float_value)),

    _ratio: $ => seq($._range_number, '/', $._range_number),

    parenthesized_query: $ => seq(
      '(',
      $._query,
      ')',
    ),

    binary_query: $ => prec.left(seq(
      $._query,
      choice('and', 'or'),
      $._query,
    )),

    unary_query: $ => prec(1, seq(
      choice('not', 'only'),
      $._query,
    )),

    selector_query: $ => seq(
      'selector',
      '(',
      $._selector,
      ')',
    ),

    // Property Values

    _value: $ => prec(-1, choice(
      alias($.identifier, $.plain_value),
      $.plain_value,
      $.color_value,
      $.integer_value,
      $.float_value,
      $.string_value,
      $.grid_value,
      $.binary_expression,
      $.parenthesized_value,
      $.call_expression,
      alias($._url, $.call_expression),
      alias($._progid, $.call_expression),
      alias($._progid_name, $.plain_value),
      alias($._if, $.call_expression),
      alias('if', $.plain_value),
      alias($._syntax_type, $.plain_value),
      $.important,
    )),

    parenthesized_value: $ => seq(
      '(',
      sep1(',', repeat1($._value)),
      ')',
    ),

    color_value: _ => seq('#', token.immediate(/[0-9a-fA-F]{3,8}/)),

    string_value: $ => choice(
      seq(
        '\'',
        repeat(choice(
          alias(/[^\\'\n]+/, $.string_content),
          $.escape_sequence,
          alias($._escaped_newline, $.escape_sequence),
        )),
        '\'',
      ),
      seq(
        '"',
        repeat(choice(
          alias(/[^\\"\n]+/, $.string_content),
          $.escape_sequence,
          alias($._escaped_newline, $.escape_sequence),
        )),
        '"',
      ),
    ),

    _escaped_newline: _ => /\\(\r\n?|\n)/,

    escape_sequence: _ => token(seq(
      '\\',
      choice(
        /[0-9a-fA-F]{1,6}\s?/,
        /[^0-9a-fA-F\n\r]/,
      ),
    )),

    integer_value: $ => seq(
      token(seq(
        optional(choice('+', '-')),
        /\d+/,
      )),
      optional($.unit),
    ),

    float_value: $ => seq(
      token(seq(
        optional(choice('+', '-')),
        /\d*/,
        choice(
          seq('.', /\d+/),
          seq(/[eE]/, optional('-'), /\d+/),
          seq('.', /\d+/, /[eE]/, optional('-'), /\d+/),
        ),
      )),
      optional($.unit),
    ),

    unit: _ => token.immediate(/[a-zA-Z%]+/),

    grid_value: $ => seq(
      '[',
      sep(',', repeat1($._value)),
      ']',
    ),

    call_expression: $ => seq(
      alias($.identifier, $.function_name),
      $.arguments,
    ),

    _if: $ => seq(
      alias('if', $.function_name),
      alias($._if_arguments, $.arguments),
    ),

    _if_arguments: $ => seq(
      token.immediate('('),
      $.if_branch,
      repeat(seq(';', $.if_branch)),
      optional(';'),
      ')',
    ),

    if_branch: $ => seq(
      choice(
        $._query,
        alias('else', $.keyword_query),
      ),
      ':',
      sep(',', repeat1($._value)),
    ),

    media_query: $ => seq(
      alias('media', $.function_name),
      token.immediate('('),
      choice($._feature, $._range, $._query),
      ')',
    ),

    _progid: $ => seq(
      alias($._progid_name, $.function_name),
      $.arguments,
    ),

    _progid_name: _ => token(prec(1, /progid:[^/\s,;!{}()\[\]]+/)),

    // `<length>`, `<color>#`, …
    _syntax_type: _ => token(prec(1, /<[a-zA-Z-]+(\(\))?>[+#]?/)),

    _url: $ => seq(
      alias($._url_name, $.function_name),
      alias($._url_arguments, $.arguments),
    ),

    _url_arguments: $ => seq(
      token.immediate('('),
      optional(choice(
        seq($.string_value, repeat($._value)),
        // Whitespace in the URL is an error in CSS, but real data URLs have it.
        repeat1(alias($._unquoted_url, $.plain_value)),
      )),
      ')',
    ),

    // Braces are valid in a URL, but without them an unclosed one ends sooner.
    _unquoted_url: _ => token(prec(1, /([^"'(){}\\\s]|\\.)([^(){}\\\s]|\\.)*/)),

    binary_expression: $ => prec.left(seq(
      $._value,
      choice('+', '-', '*', '/'),
      $._value,
    )),

    arguments: $ => seq(
      token.immediate('('),
      sep(choice(',', ';'), repeat($._value)),
      ')',
    ),

    class_name: $ => seq(
      choice($.identifier, $.escape_sequence),
      repeat(choice(
        alias(/[a-zA-Z0-9-_\u{A0}-\u{10FFFF}]+/u, $.identifier),
        $.escape_sequence,
      )),
    ),

    identifier: _ => /(--|-?[a-zA-Z_\u{A0}-\u{10FFFF}])[a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*/u,

    // An identifier with at least one escape
    _escaped_identifier: _ => /(--[a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*|-?([a-zA-Z_\u{A0}-\u{10FFFF}][a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*)?)(\\([0-9a-fA-F]{1,6}\s?|[^0-9a-fA-F\r\n])[a-zA-Z0-9-_\u{A0}-\u{10FFFF}]*)+/u,

    at_keyword: _ => /@[a-zA-Z-_]+/,

    js_comment: _ => token(prec(-1, seq('//', /.*/))),

    comment: _ => token(seq(
      '/*',
      /[^*]*\*+([^/*][^*]*\*+)*/,
      '/',
    )),

    plain_value: _ => token(seq(
      repeat(choice(
        /[-_]/,
        /\/[^\*\s,;!{}()\[\]]/, // Slash not followed by a '*' (which would be a comment)
      )),
      /[a-zA-Z]/,
      repeat(choice(
        /[^/\s,;!{}()\[\]]/, // Not a slash, not a delimiter character
        /\/[^\*\s,;!{}()\[\]]/, // Slash not followed by a '*' (which would be a comment)
      )),
    )),

    important_value: _ => token(seq(
      '!',
      /[a-zA-Z]/,
      repeat(/[a-zA-Z0-9-_]/),
    )),
  },
});

/**
 * Creates a rule to optionally match one or more of the rules separated by `separator`
 *
 * @param {RuleOrLiteral} separator
 *
 * @param {RuleOrLiteral} rule
 *
 * @returns {ChoiceRule}
 */
function sep(separator, rule) {
  return optional(sep1(separator, rule));
}

/**
 * Creates a rule to match one or more of the rules separated by `separator`
 *
 * @param {RuleOrLiteral} separator
 *
 * @param {RuleOrLiteral} rule
 *
 * @returns {SeqRule}
 */
function sep1(separator, rule) {
  return seq(rule, repeat(seq(separator, rule)));
}

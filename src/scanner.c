#include "tree_sitter/parser.h"

#include <wctype.h>

enum TokenType {
    DESCENDANT_OP,
    PSEUDO_CLASS_SELECTOR_COLON,
    URL_NAME,
    CUSTOM_PROPERTY_NAME,
    ERROR_RECOVERY,
};

static inline void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

static inline void skip(TSLexer *lexer) { lexer->advance(lexer, true); }

// After a backslash, advance past the character or the line break it escapes.
static void skip_escaped(TSLexer *lexer) {
    bool is_return = lexer->lookahead == '\r';
    advance(lexer);
    if (is_return && lexer->lookahead == '\n') {
        advance(lexer);
    }
}

typedef enum {
    FOUND_BLOCK,
    FOUND_NO_BLOCK,
    FOUND_EOF,
} Lookahead;

// Look for the `{` that follows a selector. A `;` or a `}` before it means that
// this isn't a selector. Strings, comments and escapes don't count.
static Lookahead look_for_block(TSLexer *lexer) {
    bool in_line_comment = false;

    while (!lexer->eof(lexer)) {
        int32_t c = lexer->lookahead;
        advance(lexer);
        switch (c) {
            case ';':
            case '}':
                return FOUND_NO_BLOCK;
            case '{':
                return FOUND_BLOCK;
            case '\n':
                in_line_comment = false;
                break;
            case '\\':
                skip_escaped(lexer);
                break;
            case '"':
            case '\'':
                if (in_line_comment) {
                    break;
                }
                while (!lexer->eof(lexer) && lexer->lookahead != c && lexer->lookahead != '\n') {
                    bool is_escape = lexer->lookahead == '\\';
                    advance(lexer);
                    if (is_escape) {
                        skip_escaped(lexer);
                    }
                }
                advance(lexer);
                break;
            case '/':
                // `//` isn't a comment in CSS, and it can be a part of a URL. So only
                // quotes and `/*` lose their meaning after it.
                if (lexer->lookahead == '/') {
                    in_line_comment = true;
                } else if (lexer->lookahead == '*' && !in_line_comment) {
                    advance(lexer);
                    int32_t previous = 0;
                    while (!lexer->eof(lexer) && !(previous == '*' && lexer->lookahead == '/')) {
                        previous = lexer->lookahead;
                        advance(lexer);
                    }
                    advance(lexer);
                }
                break;
            default:
                break;
        }
    }
    return FOUND_EOF;
}

// `--name` is a custom property if a colon follows it, and a type selector
// otherwise. Whitespace and comments can be in between.
static bool scan_custom_property_name(TSLexer *lexer) {
    for (int i = 0; i < 2; i++) {
        if (lexer->lookahead != '-') {
            return false;
        }
        advance(lexer);
    }
    while (iswalnum(lexer->lookahead) || lexer->lookahead == '-' || lexer->lookahead == '_' ||
           lexer->lookahead == '\\' || lexer->lookahead >= 0xA0) {
        bool is_escape = lexer->lookahead == '\\';
        advance(lexer);
        if (is_escape) {
            if (lexer->eof(lexer) || lexer->lookahead == '\n' || lexer->lookahead == '\r') {
                return false;
            }
            if (iswxdigit(lexer->lookahead)) {
                for (int i = 0; i < 6 && iswxdigit(lexer->lookahead); i++) {
                    advance(lexer);
                }
                if (iswspace(lexer->lookahead)) {
                    advance(lexer);
                }
            } else {
                advance(lexer);
            }
        }
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = CUSTOM_PROPERTY_NAME;

    for (;;) {
        while (iswspace(lexer->lookahead)) {
            advance(lexer);
        }
        if (lexer->lookahead != '/') {
            return lexer->lookahead == ':';
        }
        advance(lexer);
        if (lexer->lookahead != '*') {
            return false;
        }
        advance(lexer);
        int32_t previous = 0;
        while (!lexer->eof(lexer) && !(previous == '*' && lexer->lookahead == '/')) {
            previous = lexer->lookahead;
            advance(lexer);
        }
        advance(lexer);
    }
}

// The name of `url(…)`. It's only a function, with its own syntax for the
// argument, if a parenthesis follows it.
static bool scan_url_name(TSLexer *lexer) {
    const char *name = "url";
    for (unsigned i = 0; i < 3; i++) {
        if (towlower(lexer->lookahead) != (wint_t)name[i]) {
            return false;
        }
        advance(lexer);
    }
    lexer->mark_end(lexer);
    lexer->result_symbol = URL_NAME;
    return lexer->lookahead == '(';
}

void *tree_sitter_css_external_scanner_create() { return NULL; }

void tree_sitter_css_external_scanner_destroy(void *payload) {}

unsigned tree_sitter_css_external_scanner_serialize(void *payload, char *buffer) { return 0; }

void tree_sitter_css_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {}

bool tree_sitter_css_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    if (valid_symbols[ERROR_RECOVERY]) {
        return false;
    }

    if (iswspace(lexer->lookahead) && valid_symbols[DESCENDANT_OP]) {
        lexer->result_symbol = DESCENDANT_OP;

        skip(lexer);
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        lexer->mark_end(lexer);

        if (lexer->lookahead == '#' || lexer->lookahead == '.' || lexer->lookahead == '[' || lexer->lookahead == '-' ||
            lexer->lookahead == '*' || lexer->lookahead == '&' || lexer->lookahead == '_' || lexer->lookahead == '\\' ||
            lexer->lookahead >= 0xA0 || iswalnum(lexer->lookahead)) {
            return true;
        }

        if (lexer->lookahead == ':') {
            advance(lexer);
            if (iswspace(lexer->lookahead)) {
                return false;
            }
            return look_for_block(lexer) == FOUND_BLOCK;
        }
    }

    if (valid_symbols[CUSTOM_PROPERTY_NAME]) {
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        if (lexer->lookahead == '-') {
            return scan_custom_property_name(lexer);
        }
    }

    if (valid_symbols[URL_NAME]) {
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        if (lexer->lookahead == 'u' || lexer->lookahead == 'U') {
            return scan_url_name(lexer);
        }
    }

    if (valid_symbols[PSEUDO_CLASS_SELECTOR_COLON]) {
        while (iswspace(lexer->lookahead)) {
            skip(lexer);
        }
        if (lexer->lookahead == ':') {
            advance(lexer);
            if (lexer->lookahead == ':') {
                return false;
            }
            lexer->mark_end(lexer);
            lexer->result_symbol = PSEUDO_CLASS_SELECTOR_COLON;

            // We need a `{` to be a pseudo class selector, a `;` indicates a property.
            //
            // If we're at eof, and we happened to *not* find an opening brace to indicate we have a pseudo class
            // selector, we should *still* return one at EOF. This will improve error recovery, and the malformed code
            // can be parsed as an erroneous pseudo-class selector, rather than an erroneous property.
            return look_for_block(lexer) != FOUND_NO_BLOCK;
        }
    }

    return false;
}

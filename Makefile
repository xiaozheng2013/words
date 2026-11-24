PROJECT_NAME := wordMem
ARCHIVE := $(PROJECT_NAME).tar.gz

# Files and directories to exclude from the archive
EXCLUDES := --exclude='node_modules' \
            --exclude='.git' \
            --exclude='$(ARCHIVE)' \
            --exclude='.DS_Store'

.PHONY: archive clean

# Always rebuild. The archive is written to a temp dir OUTSIDE the project and
# moved into place, because writing it inside the directory being packed makes
# tar fail with "file changed as we read it".
archive:
	@tmpdir=$$(mktemp -d /tmp/$(PROJECT_NAME).XXXXXX) && \
	tar czf "$$tmpdir/$(ARCHIVE)" $(EXCLUDES) -C .. $(notdir $(CURDIR)) && \
	mv "$$tmpdir/$(ARCHIVE)" "$(ARCHIVE)" && \
	rm -rf "$$tmpdir" && \
	echo "Built $(ARCHIVE)"

clean:
	rm -f $(ARCHIVE)
